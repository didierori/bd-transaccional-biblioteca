// Catálogo de los 35 reportes. Cada uno invoca un procedimiento almacenado de Oracle.
const anio = { name: 'anio', label: 'Año (vacío = año actual)', type: 'number' };
const R = (id, tipo, titulo, proc, descripcion, params = []) => ({ id, tipo, titulo, proc, descripcion, params });

module.exports = [
  // ---- Básicos
  R('B01', 'Básico', 'Catálogo de libros por categoría', 'sp_rep_b01_catalogo_categoria', 'Libros con autor, año, stock y estado de stock.'),
  R('B02', 'Básico', 'Socios por programa y tipo', 'sp_rep_b02_socios_programa', 'Cantidad de socios (total y activos) por programa.'),
  R('B03', 'Básico', 'Libros con stock bajo', 'sp_rep_b03_stock_bajo', 'Libros agotados o con pocas unidades disponibles.'),
  R('B04', 'Básico', 'Préstamos activos', 'sp_rep_b04_prestamos_activos', 'Libros prestados que aún no volvieron. «Días vencido» = días que pasaron de la fecha límite sin devolverlos.'),
  R('B05', 'Básico', 'Multas pendientes de pago', 'sp_rep_b05_multas_pendientes', 'Multas sin pagar. «Días de retraso» = lo que se demoró en devolver el libro (define el monto); «días de deuda» = tiempo que lleva la multa sin pagarse.'),
  R('B06', 'Básico', 'Autores por nacionalidad', 'sp_rep_b06_autores_nacionalidad', 'Autores y libros por nacionalidad.'),
  R('B07', 'Básico', 'Editoriales y títulos', 'sp_rep_b07_editoriales_titulos', 'Títulos y ejemplares por editorial.'),
  R('B08', 'Básico', 'Libros por década de publicación', 'sp_rep_b08_libros_decada', 'Distribución del catálogo por década.'),
  R('B09', 'Básico', 'Últimas 30 devoluciones', 'sp_rep_b09_ultimas_devoluciones', 'Devoluciones más recientes. «Días de retraso» = días de demora al devolver (0 si llegó a tiempo).'),
  R('B10', 'Básico', 'Ingresos por multas (6 meses)', 'sp_rep_b10_ingresos_6_meses', 'Monto cobrado y generado por mes.'),
  // ---- Específicos
  R('E01', 'Específico', 'Ingresos anuales por multas', 'sp_rep_e01_ingresos_anuales', 'Últimos 5 años con variación porcentual.'),
  R('E02', 'Específico', 'Socios que superaron su propio historial', 'sp_rep_e02_socios_superaron_historial', 'Socios cuyas multas de este año superan su máximo anual previo.'),
  R('E03', 'Específico', 'Top 10 deudores', 'sp_rep_e03_top_deudores', 'Socios con mayor deuda pendiente y datos de contacto.'),
  R('E04', 'Específico', 'Libros que más multas generan', 'sp_rep_e04_libros_generan_multas', 'Top 15 por ingreso de multas.'),
  R('E05', 'Específico', 'Ingresos por programa académico', 'sp_rep_e05_ingresos_programa', 'Generado, cobrado y pendiente por programa.'),
  R('E06', 'Específico', 'Ranking de categorías', 'sp_rep_e06_ranking_categorias', 'Ranking por préstamos y por ingreso de multas.'),
  R('E07', 'Específico', 'Socios reincidentes', 'sp_rep_e07_socios_reincidentes', 'Socios con 3 o más multas.'),
  R('E08', 'Específico', 'Libros que superaron su mejor año', 'sp_rep_e08_libros_superaron_historial', 'Libros con más préstamos este año que en cualquiera de los 4 anteriores.'),
  R('E09', 'Específico', 'Comportamiento de pago PRE vs POS', 'sp_rep_e09_pago_por_tipo', 'Porcentaje y velocidad de pago por tipo de socio.'),
  R('E10', 'Específico', 'Autores más prestados', 'sp_rep_e10_autores_prestados', 'Top 15 con su ingreso por multas.'),
  // ---- Complejos (PL/SQL)
  R('C01', 'Complejo', 'Estado de cuenta de un socio', 'sp_rep_c01_estado_cuenta', 'Historial de préstamos, multas y deuda total de un socio.',
    [{ name: 'codigo', label: 'Código de alumno', type: 'string', required: true }]),
  R('C02', 'Complejo', 'Cierre de caja mensual', 'sp_rep_c02_cierre_caja', 'Multas generadas y cobradas día por día, con acumulado.',
    [{ name: 'anio', label: 'Año (vacío = actual)', type: 'number' }, { name: 'mes', label: 'Mes 1-12 (vacío = actual)', type: 'number' }]),
  R('C03', 'Complejo', 'Clasificación de socios', 'sp_rep_c03_clasificacion_socios', 'Socios agrupados en A, B, C y morosos.'),
  R('C04', 'Complejo', 'Proyección de ingresos', 'sp_rep_c04_proyeccion_ingresos', '12 meses reales y proyección de 3 meses.'),
  R('C05', 'Complejo', 'Libros a reponer', 'sp_rep_c05_libros_reponer', 'Reposición sugerida según demanda de 180 días.'),
  R('C06', 'Complejo', 'Conciliación de datos', 'sp_rep_c06_conciliacion', 'Detecta inconsistencias de inventario, multas y estados.'),
  R('C07', 'Complejo', 'Ranking de morosidad', 'sp_rep_c07_ranking_morosidad', 'Deuda pendiente con porcentaje acumulado.'),
  R('C08', 'Complejo', 'Simulación de multa', 'sp_rep_c08_simulacion_multa', 'Multa según el día de devolución de un préstamo activo.',
    [{ name: 'id_prestamo', label: 'N.° de préstamo activo (vacío = el más vencido)', type: 'number' }]),
  R('C09', 'Complejo', 'Resumen anual de gestión', 'sp_rep_c09_resumen_anual', 'Indicadores del año.', [anio]),
  R('C10', 'Complejo', 'Socios a suspender o advertir', 'sp_rep_c10_socios_suspender', 'Socios que cumplen criterios de suspensión.'),
  // ---- Control (disparadores)
  R('K01', 'Control', 'Auditoría de préstamos', 'sp_rep_k01_auditoria_prestamos', 'Cada préstamo registrado, devuelto o eliminado, con su socio y su libro.'),
  R('K02', 'Control', 'Control de multas', 'sp_rep_k02_control_multas', 'Multas generadas, pagadas y condonadas.'),
  R('K03', 'Control', 'Control de inventario', 'sp_rep_k03_control_inventario', 'Cada vez que cambió el número de ejemplares de un libro y por qué.'),
  R('K04', 'Control', 'Control de socios', 'sp_rep_k04_control_socios', 'Cambios en los datos de los socios (estado, tipo y programa).'),
  R('K05', 'Control', 'Préstamos rechazados', 'sp_rep_k05_prestamos_rechazados', 'Veces que el sistema no dejó prestar un libro y por qué.')
];
