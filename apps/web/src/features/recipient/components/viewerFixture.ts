/** Two local synthetic pages, with a different second-page color for the final specimen.
 * Neither file is a real signed document or output of finalization. */
export function viewerFixture(final: boolean): File {
  const stream = (drawing: string) =>
    `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << >> /Contents 5 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Rotate 90 /Resources << >> /Contents 6 0 R >>',
    stream('1 0 0 rg\n150 200 300 400 re f\n'),
    stream((final ? '0 0 1' : '0 1 0') + ' rg\n100 150 200 300 re f\n'),
  ];
  let body = '%PDF-1.4\n';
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
  return new File([body], final ? 'synthetic-final.pdf' : 'synthetic-original.pdf', {
    type: 'application/pdf',
  });
}
