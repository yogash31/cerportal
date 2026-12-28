
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * Escape HTML content to prevent HTML injection.
 */
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };

    return entities[char];
  });
}

/**
 * Send generated certificate PDF and QR code to student.
 *
 * @param {Object} student
 * @param {Object} certificate
 * @param {Buffer} pdf
 * @param {Buffer} qr
 */
export async function sendCertificate(student, certificate, pdf, qr) {
  try {
    // Validate configuration
    if (!process.env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is missing");
    }

    if (!process.env.EMAIL_FROM) {
      throw new Error("EMAIL_FROM is missing");
    }

    // Validate student details
    if (!student || !student.email) {
      throw new Error("Student email address is missing");
    }

    if (!certificate || !certificate.certificateId) {
      throw new Error("Certificate ID is missing");
    }

    if (!pdf || !qr) {
      throw new Error("Certificate PDF or QR code is missing");
    }

    const studentName = escapeHTML(
      student.name || student.fullName || "Student"
    );

    const certificateId = escapeHTML(certificate.certificateId);

    const projectName = escapeHTML(
      certificate.projectName ||
      certificate.project?.name ||
      "Completed Project"
    );

    const verificationURL = certificate.qrVerificationURL || "";

    const safeVerificationURL = /^https?:\/\//i.test(verificationURL)
      ? escapeHTML(verificationURL)
      : "";

    // Prepare email
    const emailPayload = {
      from: process.env.EMAIL_FROM,
      to: [student.email],
      subject: "Your Project Completion Certificate - CertPortal",

      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>

        <body style="
          margin:0;
          padding:30px 15px;
          background:#f4f4f5;
          font-family:Arial,Helvetica,sans-serif;
          color:#18181b;
        ">

          <div style="
            max-width:600px;
            margin:auto;
            background:#ffffff;
            border-radius:12px;
            padding:30px;
          ">

            <h2 style="margin-top:0;color:#18181b;">
              Congratulations, ${studentName}!
            </h2>

            <p style="font-size:15px;line-height:1.7;">
              Your project completion certificate has been
              successfully generated through CertPortal.
            </p>

            <div style="
              background:#f4f4f5;
              padding:18px;
              border-radius:8px;
              margin:20px 0;
            ">
              <p style="margin:5px 0;">
                <strong>Student:</strong> ${studentName}
              </p>

              <p style="margin:5px 0;">
                <strong>Project:</strong> ${projectName}
              </p>

              <p style="margin:5px 0;">
                <strong>Certificate ID:</strong> ${certificateId}
              </p>
            </div>

            <p style="font-size:15px;line-height:1.7;">
              Your certificate PDF and verification QR code
              are attached to this email.
            </p>

            ${
              safeVerificationURL
                ? `
                  <div style="text-align:center;margin:25px 0;">
                    <a
                      href="${safeVerificationURL}"
                      style="
                        display:inline-block;
                        background:#18181b;
                        color:#ffffff;
                        text-decoration:none;
                        padding:12px 24px;
                        border-radius:6px;
                        font-weight:bold;
                      "
                    >
                      Verify Certificate
                    </a>
                  </div>
                `
                : ""
            }

            <p style="
              font-size:13px;
              color:#71717a;
              line-height:1.6;
              margin-top:30px;
            ">
              This is an automatically generated email from
              CertPortal. Please keep your certificate safe.
            </p>

            <p style="font-size:14px;">
              Regards,<br>
              <strong>CertPortal Team</strong>
            </p>

          </div>

        </body>
        </html>
      `,

      attachments: [
        {
          filename: `${certificate.certificateId}.pdf`,
          content: Buffer.from(pdf).toString("base64"),
          content_type: "application/pdf"
        },
        {
          filename: "verification-qr.png",
          content: Buffer.from(qr).toString("base64"),
          content_type: "image/png"
        }
      ]
    };

    // Send email through Resend
    const { data, error } = await resend.emails.send(emailPayload);

    if (error) {
      console.error("Resend API error:", error);
      throw new Error(error.message || "Email delivery failed");
    }

    console.log("Certificate email accepted by Resend:", data?.id);

    return {
      success: true,
      message: "Certificate email sent successfully",
      emailId: data?.id
    };

  } catch (error) {
    console.error("Certificate email error:", error.message);
    throw error;
  }
}
