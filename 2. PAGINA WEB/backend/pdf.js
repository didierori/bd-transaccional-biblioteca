// Genera el PDF de un reporte (A4 horizontal, tabla con encabezado repetido y paginación).
const PDFDocument = require('pdfkit');

const NOMBRES = {
  dias_retraso: 'DÍAS DE RETRASO', dias_deuda: 'DÍAS DE DEUDA', dias_vencido: 'DÍAS VENCIDO',
  dias_retraso_promedio: 'RETRASO PROMEDIO (DÍAS)', dias_deuda_mas_antigua: 'DÍAS DE LA DEUDA MÁS ANTIGUA',
  anio: 'AÑO', dias_promedio_pago: 'DÍAS PROMEDIO PARA PAGAR'
};
const NOTAS = {
  dias_retraso: 'Días de retraso: días que se tardó de más en devolver el libro (es lo que define el monto de la multa).',
  dias_deuda: 'Días de deuda: días que lleva la multa sin pagarse, contados desde que se generó.',
  dias_vencido: 'Días vencido: días que pasaron de la fecha límite y el libro todavía no se devuelve.'
};
const etiqueta = n => NOMBRES[n] || n.replace(/_/g, ' ').toUpperCase();

function fmt(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

function generarPDF({ titulo, descripcion, columnas, filas }, salida) {
  const M = 36;
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: M, bufferPages: true });
  doc.pipe(salida);
  const ancho = doc.page.width - 2 * M;
  const fondo = doc.page.height - M - 18;

  // Encabezado del documento
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#1e4f7a').text(titulo, M, M);
  doc.font('Helvetica').fontSize(9).fillColor('#555555');
  if (descripcion) doc.text(descripcion);
  doc.text(`Biblioteca - generado el ${new Date().toLocaleString('es-PE')} - ${filas.length} registro(s)`);
  const notas = columnas.filter(c => NOTAS[c]).map(c => NOTAS[c]);
  if (notas.length) doc.fillColor('#1e4f7a').text(notas.join('  |  '), { width: ancho });
  doc.moveDown(0.6);

  if (!columnas.length || !filas.length) {
    doc.fillColor('#000000').fontSize(11).text('Sin resultados para los parámetros indicados.');
  } else {
    // Anchos proporcionales al contenido
    const pesos = columnas.map(c => {
      const mayor = filas.slice(0, 300).reduce((m, f) => Math.max(m, fmt(f[c]).length), 0);
      return Math.min(Math.max(c.length, mayor), 45) + 3;
    });
    const suma = pesos.reduce((a, b) => a + b, 0);
    const anchos = pesos.map(p => (p / suma) * ancho);
    const numerica = columnas.map(c => {
      const f = filas.find(x => x[c] !== null && x[c] !== undefined);
      return !!f && typeof f[c] === 'number';
    });

    const dibujarEncabezado = y => {
      doc.font('Helvetica-Bold').fontSize(8);
      const h = Math.max(...columnas.map((c, i) => doc.heightOfString(etiqueta(c), { width: anchos[i] - 8 }))) + 8;
      doc.rect(M, y, ancho, h).fill('#1e4f7a');
      let x = M;
      columnas.forEach((c, i) => {
        doc.fillColor('#ffffff').text(etiqueta(c), x + 4, y + 4, { width: anchos[i] - 8, align: numerica[i] ? 'right' : 'left' });
        x += anchos[i];
      });
      return y + h;
    };

    let y = dibujarEncabezado(doc.y);
    doc.font('Helvetica').fontSize(8);
    filas.forEach((fila, idx) => {
      const textos = columnas.map(c => fmt(fila[c]));
      const h = Math.max(...textos.map((t, i) => doc.heightOfString(t, { width: anchos[i] - 8 }))) + 8;
      if (y + h > fondo) {
        doc.addPage();
        y = dibujarEncabezado(M);
        doc.font('Helvetica').fontSize(8);
      }
      if (idx % 2 === 0) doc.rect(M, y, ancho, h).fill('#eaf2fa');
      let x = M;
      textos.forEach((t, i) => {
        doc.fillColor('#111111').text(t, x + 4, y + 4, { width: anchos[i] - 8, align: numerica[i] ? 'right' : 'left' });
        x += anchos[i];
      });
      y += h;
    });
  }

  // Numeración de páginas
  const rango = doc.bufferedPageRange();
  for (let i = 0; i < rango.count; i++) {
    doc.switchToPage(rango.start + i);
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor('#777777')
       .text(`Página ${i + 1} de ${rango.count}`, M, doc.page.height - 26, { width: ancho, align: 'center', lineBreak: false });
  }
  doc.end();
}

module.exports = { generarPDF };
