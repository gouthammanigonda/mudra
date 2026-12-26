/** Synthetic PDF 1.6: four rotations, inset CropBox, UserUnit, static annotation and widget appearances. */
export function representativePdf() {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [ 9 0 R 11 0 R 13 0 R 15 0 R ] /NeedAppearances false >> >>',
    '<< /Type /Pages /Count 4 /Kids [3 0 R 4 0 R 5 0 R 6 0 R] >>',
    ...[0, 90, 180, 270].map(
      (rotation, index) =>
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /CropBox [40 50 240 350] /UserUnit 1.5 /Rotate ${rotation} /Resources << >> /Contents 7 0 R /Annots [${8 + 2 * index} 0 R ${9 + 2 * index} 0 R] >>`,
    ),
  ];
  const stream = (drawing: string, extra = '') =>
    `<< ${extra} /Length ${drawing.length} >>\nstream\n${drawing}endstream`;
  objects.push(stream('1 0 0 rg\n60 80 40 40 re f\n'));
  for (let index = 0; index < 4; index++) {
    objects.push(
      `<< /Type /Annot /Subtype /Square /Rect [120 150 160 190] /P ${3 + index} 0 R /F 4 /AP << /N 16 0 R >> >>`,
      `<< /Type /Annot /Subtype /Widget /FT /Btn /T (Fixture${index}) /Rect [180 240 220 280] /P ${3 + index} 0 R /F 4 /V /Yes /AS /Yes /AP << /N << /Yes 17 0 R /Off 18 0 R >> >> >>`,
    );
  }
  for (const color of ['0 1 0', '0 0 1', '1 1 1']) {
    objects.push(
      stream(
        color + ' rg\n0 0 40 40 re f\n',
        '/Type /XObject /Subtype /Form /BBox [0 0 40 40] /Resources << >>',
      ),
    );
  }
  let body = '%PDF-1.6\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  body += offsets
    .slice(1)
    .map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n')
    .join('');
  body += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'ascii');
}
