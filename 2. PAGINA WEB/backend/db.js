// Capa única de acceso a Oracle: invoca exclusivamente procedimientos almacenados (BEGIN sp_x(...); END;).
const oracledb = require('oracledb');
const crypto = require('crypto');

let pool;

async function iniciar() {
  pool = await oracledb.createPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectString: process.env.DB_CONNECT,
    poolMin: 1,
    poolMax: 5
  });
}

function hash(texto) {
  return crypto.createHash('sha256').update(String(texto ?? ''), 'utf8').digest('hex');
}

function enlazar(def, valor) {
  const vacio = valor === undefined || valor === null || valor === '';
  if (def.type === 'number') {
    if (vacio) return { val: null, type: oracledb.NUMBER };
    const n = Number(valor);
    if (Number.isNaN(n)) {
      const e = new Error(`"${def.label || def.name}" debe ser numérico`);
      e.status = 400;
      throw e;
    }
    return { val: n, type: oracledb.NUMBER };
  }
  return { val: vacio ? null : String(valor), type: oracledb.STRING };
}

async function llamar(proc, params = [], conCursor = false, auditUser = null) {
  if (!/^[a-z0-9_]+$/i.test(proc)) throw new Error('Procedimiento no válido');
  let conn;
  let idSet = false;
  try {
    conn = await pool.getConnection();
    if (auditUser) {
      await conn.execute('BEGIN DBMS_SESSION.SET_IDENTIFIER(:uid); END;', {
        uid: { val: String(auditUser).slice(0, 60), type: oracledb.STRING }
      });
      idSet = true;
    }
    const binds = {};
    const lista = params.map((p, i) => { binds['p' + i] = p; return ':p' + i; });
    if (conCursor) {
      binds.cur = { dir: oracledb.BIND_OUT, type: oracledb.CURSOR };
      lista.push(':cur');
    }
    const r = await conn.execute(`BEGIN ${proc}(${lista.join(', ')}); END;`, binds, {
      outFormat: oracledb.OUT_FORMAT_ARRAY
    });
    if (!conCursor) {
      await conn.commit();
      return { columnas: [], filas: [] };
    }
    const rs = r.outBinds.cur;
    const columnas = rs.metaData.map(m => m.name.toLowerCase());
    const filas = [];
    let lote;
    while ((lote = await rs.getRows(1000)).length) {
      for (const f of lote) {
        const o = {};
        columnas.forEach((c, i) => { o[c] = f[i]; });
        filas.push(o);
      }
    }
    await rs.close();
    return { columnas, filas };
  } finally {
    if (conn) {
      if (idSet) {
        try { await conn.execute('BEGIN DBMS_SESSION.CLEAR_IDENTIFIER; END;'); } catch (_) {}
      }
      await conn.close();
    }
  }
}

function mensajeError(e) {
  const m = /ORA-20\d{3}:\s*([^\n]*)/.exec(e.message || '');
  if (m) return m[1];
  return e.message || 'Error inesperado';
}

module.exports = { iniciar, hash, enlazar, llamar, mensajeError };