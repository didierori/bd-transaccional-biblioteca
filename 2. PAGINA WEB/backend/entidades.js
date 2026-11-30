// Configuración de mantenimiento (CRUD). Cada operación invoca un procedimiento almacenado.
const N = 'number', S = 'string';
const f = (name, label, type, extra = {}) => ({ name, label, type, ...extra });

module.exports = {
  categorias: {
    titulo: 'Categorías', id: 'id_categoria',
    listar: 'sp_categorias_listar', crear: 'sp_categorias_crear', actualizar: 'sp_categorias_actualizar', eliminar: 'sp_categorias_eliminar',
    campos: [f('nombre', 'Nombre', S, { required: true }), f('descripcion', 'Descripción', S)]
  },
  autores: {
    titulo: 'Autores', id: 'id_autor',
    listar: 'sp_autores_listar', crear: 'sp_autores_crear', actualizar: 'sp_autores_actualizar', eliminar: 'sp_autores_eliminar',
    campos: [f('nombre', 'Nombre', S, { required: true }), f('nacionalidad', 'Nacionalidad', S), f('fecha_nacimiento', 'Fecha de nacimiento', S, { ui: 'date' })]
  },
  editoriales: {
    titulo: 'Editoriales', id: 'id_editorial',
    listar: 'sp_editoriales_listar', crear: 'sp_editoriales_crear', actualizar: 'sp_editoriales_actualizar', eliminar: 'sp_editoriales_eliminar',
    campos: [f('nombre', 'Nombre', S, { required: true }), f('pais', 'País', S)]
  },
  libros: {
    titulo: 'Libros', id: 'id_libro',
    ocultarCols: ['id_autor', 'id_editorial', 'id_categoria'],
    listar: 'sp_libros_listar', crear: 'sp_libros_crear', actualizar: 'sp_libros_actualizar', eliminar: 'sp_libros_eliminar',
    campos: [
      f('isbn', 'ISBN', S, { required: true }), f('titulo', 'Título', S, { required: true }),
      f('anio_publicacion', 'Año de publicación', N),
      f('id_autor', 'Autor', N, { required: true, ref: { ent: 'autores', id: 'id_autor', label: ['nombre'] } }),
      f('id_editorial', 'Editorial', N, { required: true, ref: { ent: 'editoriales', id: 'id_editorial', label: ['nombre'] } }),
      f('id_categoria', 'Categoría', N, { required: true, ref: { ent: 'categorias', id: 'id_categoria', label: ['nombre'] } }),
      f('ejemplares_total', 'Ejemplares totales', N, { required: true })
    ]
  },
  socios: {
    titulo: 'Socios', id: 'id_socio',
    listar: 'sp_socios_listar', crear: 'sp_socios_crear', actualizar: 'sp_socios_actualizar', eliminar: 'sp_socios_eliminar',
    campos: [
      f('codigo_alumno', 'Código de alumno', S, { required: true }), f('nombres', 'Nombres', S, { required: true }),
      f('apellidos', 'Apellidos', S, { required: true }), f('email', 'Email', S), f('telefono', 'Teléfono', S),
      f('programa', 'Programa', S),
      f('tipo', 'Tipo', S, { opciones: ['PRE', 'POS'] }), f('estado', 'Estado', S, { opciones: ['ACTIVO', 'INACTIVO'] })
    ]
  },
  prestamos: {
    titulo: 'Préstamos', id: 'id_prestamo',
    listar: 'sp_prestamos_listar', buscar: true, crear: 'sp_prestamos_registrar', eliminar: 'sp_prestamos_eliminar',
    acciones: {
      renovar: { proc: 'sp_prestamos_renovar', etiqueta: 'Renovar' },
      devolver: {
        proc: 'sp_prestamos_devolver',
        etiqueta: 'Devolver',
        params: [
          f('estado_devolucion', 'Estado del libro', S, { required: true }),
          f('observaciones', 'Observaciones', S),
          f('monto_dano', 'Penalidad por daño o reposición (S/)', N)
        ]
      }
    },
    campos: [
      f('id_libro', 'Libro', N, { required: true, ref: { ent: 'libros', id: 'id_libro', label: ['titulo'] } }),
      f('id_socio', 'Socio', N, { required: true, ref: { ent: 'socios', id: 'id_socio', label: ['codigo_alumno', 'apellidos', 'nombres'] } }),
      f('dias', 'Días de préstamo', N)
    ]
  },
  reservas: {
    titulo: 'Reservas', id: 'id_reserva',
    listar: 'sp_reservas_listar', buscar: true, crear: 'sp_reservas_crear',
    acciones: {
      aceptar: { proc: 'sp_reservas_aceptar', etiqueta: 'Aceptar préstamo' },
      cancelar: { proc: 'sp_reservas_cancelar', etiqueta: 'Cancelar' }
    },
    campos: [
      f('id_libro', 'Libro', N, { required: true, ref: { ent: 'libros', id: 'id_libro', label: ['titulo'] } }),
      f('id_socio', 'Socio', N, { required: true, ref: { ent: 'socios', id: 'id_socio', label: ['codigo_alumno', 'apellidos', 'nombres'] } })
    ]
  },
  multas: {
    titulo: 'Multas', id: 'id_multa',
    listar: 'sp_multas_listar', buscar: true, eliminar: 'sp_multas_eliminar',
    acciones: { pagar: { proc: 'sp_multas_pagar', etiqueta: 'Cobrar' } },
    campos: []
  },
  usuarios: {
    titulo: 'Operadores', id: 'id_usuario', soloAdmin: true,
    listar: 'sp_usuarios_listar', crear: 'sp_usuarios_crear', actualizar: 'sp_usuarios_actualizar', eliminar: 'sp_usuarios_eliminar',
    campos: [
      f('username', 'Usuario', S, { required: true }),
      f('nombre_completo', 'Nombre completo', S, { required: true }),
      f('rol', 'Rol', S, { required: true, opciones: ['BIBLIOTECARIO', 'ADMIN'] }),
      f('password', 'Contraseña (obligatoria al crear; vacío = mantener)', S, { ui: 'password', hash: true, reqCreate: true }),
      f('activo', 'Activo', S, { required: true, opciones: ['S', 'N'] })
    ]
  }
};