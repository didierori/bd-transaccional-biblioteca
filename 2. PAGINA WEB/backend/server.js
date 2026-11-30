require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');
const REPORTES = require('./catalogo');
const ENT = require('./entidades');
const { generarPDF } = require('./pdf');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SECRET = process.env.SESSION_SECRET || db.hash((process.env.DB_USER || 'bib') + ':' + (process.env.DB_PASSWORD || 'secret'));
const COOKIE_NAME = 'biblio_sid';

const h = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e.message);
  res.status(e.status || 500).json({ error: db.mensajeError(e) });
});
const falla = (status, msg) => { const e = new Error(msg); e.status = status; return e; };

// ------------------------------------------------------------------ Sesiones firmadas (HMAC-SHA256)
function firmarSesion(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 12 * 3600 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function leerSesion(req) {
  const raw = req.headers.cookie || '';
  const match = raw.split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE_NAME + '='));
  if (!match) return null;
  const token = match.slice(COOKIE_NAME.length + 1);
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const esperado = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  if (sig.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado))) return null;
  try {
    const obj = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!obj.exp || obj.exp < Date.now()) return null;
    return obj;
  } catch (_) {
    return null;
  }
}

app.use((req, res, next) => {
  req.user = leerSesion(req);
  next();
});

const esStaff = u => u && (u.rol === 'ADMIN' || u.rol === 'BIBLIOTECARIO');
const requireAuth = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Debe iniciar sesión para realizar esta acción' });
  next();
};
const requireStaff = (req, res, next) => {
  if (!esStaff(req.user)) return res.status(403).json({ error: 'Acceso restringido al personal de biblioteca' });
  next();
};
const requireSocio = (req, res, next) => {
  if (!req.user || req.user.rol !== 'SOCIO') return res.status(403).json({ error: 'Acceso exclusivo para socios' });
  next();
};

const auditId = req => req.user ? (req.user.username || req.user.codigo_alumno) : null;

// ------------------------------------------------------------------ Autenticación
app.get('/api/sesion', (req, res) => {
  if (!req.user) return res.json({ usuario: null });
  const { exp, ...usuario } = req.user;
  res.json({ usuario });
});

app.post('/api/auth/login', h(async (req, res) => {
  const { modo, usuario, password } = req.body || {};
  if (!usuario || !password) throw falla(400, 'Ingrese usuario y contraseña');
  let sesion;
  if (modo === 'socio') {
    const cod = String(usuario).trim().toUpperCase();
    const { filas } = await db.llamar('sp_auth_login_socio', [
      db.enlazar({ type: 'string' }, cod),
      db.enlazar({ type: 'string' }, db.hash(password)),
      db.enlazar({ type: 'string' }, db.hash(cod))
    ], true);
    sesion = filas[0];
  } else {
    const { filas } = await db.llamar('sp_auth_login_staff', [
      db.enlazar({ type: 'string' }, String(usuario).trim()),
      db.enlazar({ type: 'string' }, db.hash(password))
    ], true);
    sesion = filas[0];
  }
  const token = firmarSesion(sesion);
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200`);
  res.json({ usuario: sesion });
}));

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

app.post('/api/auth/password', requireAuth, h(async (req, res) => {
  const { actual, nueva } = req.body || {};
  if (!actual || !nueva || String(nueva).length < 4) {
    throw falla(400, 'La nueva contraseña debe tener al menos 4 caracteres');
  }
  if (req.user.rol === 'SOCIO') {
    await db.llamar('sp_auth_cambiar_pass_socio', [
      db.enlazar({ type: 'number' }, req.user.id_socio),
      db.enlazar({ type: 'string' }, db.hash(actual)),
      db.enlazar({ type: 'string' }, db.hash(req.user.codigo_alumno)),
      db.enlazar({ type: 'string' }, db.hash(nueva))
    ], false, auditId(req));
  } else {
    await db.llamar('sp_auth_cambiar_pass_staff', [
      db.enlazar({ type: 'number' }, req.user.id_usuario),
      db.enlazar({ type: 'string' }, db.hash(actual)),
      db.enlazar({ type: 'string' }, db.hash(nueva))
    ], false, auditId(req));
  }
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ Vistas Públicas y Resumen de Personal
app.get('/api/publico/resumen', requireStaff, h(async (req, res) => {
  const { filas } = await db.llamar('sp_dashboard_resumen', [], true);
  res.json(filas[0] || {});
}));

app.get('/api/publico/catalogo', h(async (req, res) => {
  const q = (req.query.q || '').trim();
  const datos = await db.llamar('sp_catalogo_publico', [db.enlazar({ type: 'string' }, q)], true);
  res.json(datos);
}));

// ------------------------------------------------------------------ Portal del Socio
app.get('/api/socio/resumen', requireSocio, h(async (req, res) => {
  const id = db.enlazar({ type: 'number' }, req.user.id_socio);
  const [prestamos, reservas, multas] = await Promise.all([
    db.llamar('sp_socio_mis_prestamos', [id], true),
    db.llamar('sp_socio_mis_reservas', [id], true),
    db.llamar('sp_socio_mis_multas', [id], true)
  ]);
  res.json({ prestamos, reservas, multas });
}));

app.post('/api/socio/reservar', requireSocio, h(async (req, res) => {
  const idLibro = Number(req.body && req.body.id_libro);
  if (!idLibro) throw falla(400, 'Libro no especificado');
  await db.llamar('sp_reservas_crear', [
    db.enlazar({ type: 'number' }, idLibro),
    db.enlazar({ type: 'number' }, req.user.id_socio)
  ], false, auditId(req));
  res.json({ ok: true });
}));

app.post('/api/socio/reservas/:id/cancelar', requireSocio, h(async (req, res) => {
  const idRes = Number(req.params.id);
  const { filas } = await db.llamar('sp_socio_mis_reservas', [db.enlazar({ type: 'number' }, req.user.id_socio)], true);
  if (!filas.some(r => Number(r.id_reserva) === idRes)) throw falla(403, 'La reserva no pertenece a tu cuenta');
  await db.llamar('sp_reservas_cancelar', [db.enlazar({ type: 'number' }, idRes)], false, auditId(req));
  res.json({ ok: true });
}));

app.post('/api/socio/prestamos/:id/renovar', requireSocio, h(async (req, res) => {
  const idPrest = Number(req.params.id);
  const { filas } = await db.llamar('sp_socio_mis_prestamos', [db.enlazar({ type: 'number' }, req.user.id_socio)], true);
  if (!filas.some(p => Number(p.id_prestamo) === idPrest)) throw falla(403, 'El préstamo no pertenece a tu cuenta');
  await db.llamar('sp_prestamos_renovar', [db.enlazar({ type: 'number' }, idPrest)], false, auditId(req));
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ Reportes (Personal)
app.get('/api/reportes', requireStaff, (req, res) => res.json(REPORTES));

async function ejecutarReporte(id, query, user) {
  const rep = REPORTES.find(r => r.id === id);
  if (!rep) throw falla(404, 'Reporte no encontrado');
  const params = rep.params.map(d => {
    if (d.required && (query[d.name] === undefined || query[d.name] === '')) throw falla(400, `Falta el parámetro "${d.label}"`);
    return db.enlazar(d, query[d.name]);
  });
  const datos = await db.llamar(rep.proc, params, true, user);
  return { rep, ...datos };
}

app.get('/api/reportes/:id/datos', requireStaff, h(async (req, res) => {
  const { rep, columnas, filas } = await ejecutarReporte(req.params.id, req.query, auditId(req));
  res.json({ reporte: rep, columnas, filas });
}));

app.get('/api/reportes/:id/pdf', requireStaff, h(async (req, res) => {
  const { rep, columnas, filas } = await ejecutarReporte(req.params.id, req.query, auditId(req));
  const modo = req.query.download === '1' ? 'attachment' : 'inline';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${modo}; filename="reporte-${rep.id}.pdf"`);
  generarPDF({ titulo: `${rep.id} - ${rep.titulo}`, descripcion: rep.descripcion, columnas, filas }, res);
}));

// ------------------------------------------------------------------ Mantenimiento CRUD (Personal)
const entidad = (k, user) => {
  const e = ENT[k];
  if (!e) throw falla(404, 'Entidad no encontrada');
  if (e.soloAdmin && (!user || user.rol !== 'ADMIN')) throw falla(403, 'Solo el administrador puede gestionar operadores');
  return e;
};

app.get('/api/meta', requireStaff, (req, res) => {
  const meta = {};
  for (const [k, e] of Object.entries(ENT)) {
    if (e.soloAdmin && req.user.rol !== 'ADMIN') continue;
    meta[k] = {
      titulo: e.titulo, id: e.id, campos: e.campos, ocultarCols: e.ocultarCols || [],
      acciones: Object.entries(e.acciones || {}).map(([a, v]) => ({ clave: a, etiqueta: v.etiqueta })),
      buscar: !!e.buscar, puedeCrear: !!e.crear, puedeEditar: !!e.actualizar, puedeEliminar: !!e.eliminar
    };
  }
  res.json(meta);
});

const idParam = v => db.enlazar({ type: 'number', name: 'id', label: 'id' }, v);
const camposParams = (e, body, esCreacion = false) => e.campos.map(c => {
  let val = body[c.name];
  const vacio = val === undefined || val === null || val === '';
  if ((c.required || (esCreacion && c.reqCreate)) && vacio) throw falla(400, `Falta "${c.label}"`);
  if (c.hash) val = vacio ? null : db.hash(val);
  return db.enlazar(c, val);
});

app.get('/api/:ent', requireStaff, h(async (req, res) => {
  const e = entidad(req.params.ent, req.user);
  const params = e.buscar ? [db.enlazar({ type: 'string', name: 'q' }, (req.query.q || '').trim())] : [];
  res.json(await db.llamar(e.listar, params, true, auditId(req)));
}));
app.post('/api/:ent', requireStaff, h(async (req, res) => {
  const e = entidad(req.params.ent, req.user);
  if (!e.crear) throw falla(405, 'Operación no permitida');
  await db.llamar(e.crear, camposParams(e, req.body, true), false, auditId(req));
  res.json({ ok: true });
}));
app.put('/api/:ent/:id', requireStaff, h(async (req, res) => {
  const e = entidad(req.params.ent, req.user);
  if (!e.actualizar) throw falla(405, 'Operación no permitida');
  await db.llamar(e.actualizar, [idParam(req.params.id), ...camposParams(e, req.body, false)], false, auditId(req));
  res.json({ ok: true });
}));
app.delete('/api/:ent/:id', requireStaff, h(async (req, res) => {
  const e = entidad(req.params.ent, req.user);
  if (!e.eliminar) throw falla(405, 'Operación no permitida');
  await db.llamar(e.eliminar, [idParam(req.params.id)], false, auditId(req));
  res.json({ ok: true });
}));
app.post('/api/:ent/:id/:accion', requireStaff, h(async (req, res) => {
  const e = entidad(req.params.ent, req.user);
  const a = (e.acciones || {})[req.params.accion];
  if (!a) throw falla(404, 'Acción no encontrada');
  const extraParams = (a.params || []).map(c => {
    const val = (req.body || {})[c.name];
    const vacio = val === undefined || val === null || val === '';
    if (c.required && vacio) throw falla(400, `Falta "${c.label}"`);
    return db.enlazar(c, vacio ? null : val);
  });
  await db.llamar(a.proc, [idParam(req.params.id), ...extraParams], false, auditId(req));
  res.json({ ok: true });
}));

db.iniciar().then(() => {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Biblioteca lista en http://localhost:${port}`));
}).catch(e => {
  console.error('\nNo se pudo conectar a Oracle: ' + e.message + '\n');
  if (/ORA-01017/.test(e.message)) console.error('-> Usuario o contraseña incorrectos. Revisa DB_USER y DB_PASSWORD en el archivo .env');
  else if (/ORA-12514|ORA-12541|ORA-12154|NJS-515|NJS-518/.test(e.message)) console.error('-> No se encontró la base. Revisa DB_CONNECT en .env (formato servidor:puerto/servicio, por ejemplo localhost:1521/XEPDB1) y que Oracle esté encendido.');
  else console.error('-> Revisa el archivo .env y que Oracle esté encendido.');
  process.exit(1);
});