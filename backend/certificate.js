import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export const makeQR = (url) => QRCode.toBuffer(url, { width: 400, margin: 1 });

export function makePDF({ student, project, certificate }, photo, qr) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
    const navy = '#10294d', gold = '#b8913a';
    const classic = certificate.templateId !== 'modern';
    doc.rect(0, 0, 842, 595).fill(classic ? '#ffffff' : '#faf6ea');
    if (classic) doc.lineWidth(14).rect(18, 18, 806, 559).stroke(navy).lineWidth(2).rect(34, 34, 774, 527).stroke(gold);
    else doc.rect(0, 0, 842, 22).fill(navy).rect(0, 573, 842, 22).fill(navy).rect(0, 22, 842, 5).fill(gold);

    const line = (text, y, size, color = navy, font = 'Helvetica', x = 60, width = 722) =>
      doc.font(font).fontSize(size).fillColor(color).text(text, x, y, { width, height: size * 2.4, align: 'center', ellipsis: true });
    const date = (d) => new Date(d).toLocaleDateString('en-GB');

    doc.circle(90, 82, 28).fill(navy);
    line(process.env.COMPANY_LOGO_TEXT || 'YC', 74, 18, gold, 'Helvetica-Bold', 62, 56);
    line(process.env.COMPANY_NAME || 'Your Company', 55, 16, navy, 'Helvetica-Bold', 180, 482);
    line(certificate.certificateTitle, 95, 26, gold, 'Times-Bold', 180, 482);
    doc.image(photo, 700, 55, { fit: [85, 105], align: 'center' });
    line('This certificate is awarded to', 185, 14);
    line(student.name, 212, 32, navy, 'Times-BoldItalic');
    line('for successfully completing the project', 265, 14);
    line(project.title, 290, 20, navy, 'Helvetica-Bold');
    line(`${date(project.startDate)} to ${date(project.endDate)} (${project.duration})`, 345, 12);
    if (project.technologies) line(`Technologies: ${project.technologies}`, 367, 12);
    if (project.mentorName) line(`Mentor: ${project.mentorName}`, 397, 12);
    doc.image(qr, 70, 425, { width: 100 });
    line(certificate.certificateId, 532, 9, navy, 'Helvetica', 50, 150);
    line(`Issued on ${date(certificate.issueDate)}`, 500, 12, navy, 'Helvetica', 300, 242);
    line(process.env.SIGNATORY_NAME || 'Authorised Signatory', 470, 18, navy, 'Times-Italic', 580, 200);
    doc.moveTo(590, 500).lineTo(770, 500).lineWidth(1).stroke(navy);
    line('Signature', 507, 10, navy, 'Helvetica', 580, 200);
    doc.circle(520, 455, 30).lineWidth(3).stroke(gold);
    line('SEAL', 449, 12, gold, 'Helvetica-Bold', 490, 60);
    doc.end();
  });
}
