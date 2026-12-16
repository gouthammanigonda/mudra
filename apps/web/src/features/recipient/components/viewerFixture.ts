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
  return writeViewerPdf(objects, final ? 'synthetic-final.pdf' : 'synthetic-original.pdf');
}

/** ASCII-only fixture builder; offsets and stream lengths are byte counts. */
function writeViewerPdf(objects: readonly string[], filename: string): File {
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
  return new File([body], filename, {
    type: 'application/pdf',
  });
}

/** Real PDF bytes for visual review; the geometric color fixture remains unchanged. */
export function agreementViewerFixture(): File {
  const text = (font: 'F1' | 'F2', size: number, x: number, y: number, value: string) =>
    `BT /${font} ${size} Tf ${x} ${y} Td (${value}) Tj ET\n`;
  const line = (x: number, y: number, end: number) =>
    `${x} ${y} m ${end} ${y} l S\n`;
  const stream = (drawing: string) =>
    `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`;
  const body = [
    text('F2', 19, 121, 559, 'SERVICE AGREEMENT'),
    text('F1', 10, 128, 530, 'NORTHSTAR STUDIO - SAMPLE DOCUMENT'),
    '0.65 G 0.6 w\n',
    line(56, 517, 404),
    '0.13 g\n',
    text('F1', 12, 56, 492, 'This agreement is entered into by the parties identified'),
    text('F1', 12, 56, 475, 'below for the provision of creative services.'),
    text('F2', 12, 56, 450, '1. Scope of services'),
    text('F1', 12, 56, 430, 'The parties agree to the delivery of the project described'),
    text('F1', 12, 56, 413, 'in the accompanying schedule. All timelines and'),
    text('F1', 12, 56, 396, 'deliverables are for illustrative purposes only.'),
    text('F2', 12, 56, 370, '2. Terms'),
    text('F1', 12, 56, 350, 'Both parties acknowledge the terms and agree to review'),
    text('F1', 12, 56, 333, 'all information before signing.'),
    '0.88 G 0.5 w\n',
    ...[309, 298, 287, 276, 265].map((y) => line(56, y, 404)),
    '0.13 g\n',
    text('F2', 12, 56, 243, '3. Acceptance'),
    text('F1', 12, 56, 223, 'By signing below, the parties confirm acceptance'),
    text('F1', 12, 56, 206, 'of the agreement.'),
    '0.55 G 0.7 w\n',
    line(56, 118, 245),
    line(280, 118, 404),
    '0.13 g\n',
    text('F1', 11, 56, 103, 'Authorized signature'),
    text('F1', 11, 280, 103, 'Date'),
  ].join('');
  const schedule = [
    text('F2', 19, 167, 559, 'SCHEDULE A'),
    text('F1', 10, 128, 530, 'NORTHSTAR STUDIO - SAMPLE DOCUMENT'),
    '0.65 G 0.6 w\n',
    line(56, 517, 404),
    '0.13 g\n',
    text('F2', 12, 56, 480, '4. Project deliverables'),
    text('F1', 12, 56, 459, 'The scope includes preparation and delivery of agreed'),
    text('F1', 12, 56, 442, 'creative assets. The milestones are illustrative.'),
    text('F2', 12, 56, 411, 'Milestone 01 - Discovery'),
    text('F1', 12, 56, 391, 'Review project objectives and agree on the initial scope.'),
    text('F2', 12, 56, 360, 'Milestone 02 - Delivery'),
    text('F1', 12, 56, 340, 'Deliver approved materials and confirm acceptance.'),
    '0.88 G 0.5 w\n',
    ...[309, 298, 287, 276, 265].map((y) => line(56, y, 404)),
    '0.13 g\n',
    text('F2', 12, 56, 243, '5. Additional terms'),
    text('F1', 12, 56, 223, 'Any changes to the agreed scope will be reviewed'),
    text('F1', 12, 56, 206, 'by both parties.'),
  ].join('');
  return writeViewerPdf(
    [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 460 650] /Resources << /Font << /F1 7 0 R /F2 8 0 R >> >> /Contents 5 0 R >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 460 650] /Resources << /Font << /F1 7 0 R /F2 8 0 R >> >> /Contents 6 0 R >>',
      stream(body),
      stream(schedule),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>',
    ],
    'synthetic-service-agreement.pdf',
  );
}
