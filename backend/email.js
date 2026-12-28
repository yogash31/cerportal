import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendCertificate(student, certificate, pdf, qr) {
  await transporter.sendMail({
    from: process.env.SMTP_USER,
    to: student.email,
    subject: "Your Project Certificate",
    text: `Congratulations ${student.name}! Your certificate is attached.`,
    attachments: [
      {
        filename: `${certificate.certificateId}.pdf`,
        content: pdf,
      },
      {
        filename: "verification-qr.png",
        content: qr,
      },
    ],
  });
}