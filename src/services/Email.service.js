
import nodemailer from "nodemailer";

// ==========================================
// EMAIL ENVIRONMENT VALIDATION
// ==========================================

const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_SECURE = process.env.SMTP_SECURE === "true";

const SMTP_USER = process.env.SMTP_USER?.trim();
const SMTP_PASS = process.env.SMTP_PASS?.replace(/\s/g, "");
const MAIL_FROM = process.env.MAIL_FROM?.trim() || SMTP_USER;

// ==========================================
// EMAIL TRANSPORTER
// ==========================================

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: SMTP_SECURE,

  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS,
  },

  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 20000,

  tls: {
    rejectUnauthorized: true,
  },
});

// ==========================================
// SEND EMAIL
// ==========================================

export const sendEmail = async ({
  to,
  subject,
  html,
  text,
}) => {
  try {
    if (!SMTP_USER || !SMTP_PASS) {
      throw new Error(
        "SMTP credentials missing. Check SMTP_USER and SMTP_PASS."
      );
    }

    if (!to || !subject) {
      throw new Error("Email recipient and subject are required.");
    }

    const result = await transporter.sendMail({
      from: `"Dazzle Support" <${MAIL_FROM}>`,
      to,
      subject,
      html,
      text,
    });

    console.log("Email sent successfully:", result.messageId);

    return result;
  } catch (error) {
    console.error("Email sending failed:", {
      message: error.message,
      code: error.code,
      command: error.command,
    });

    throw error;
  }
};

// ==========================================
// PASSWORD RESET EMAIL LINK
// ==========================================

export const sendPasswordResetLink = async (
  email,
  resetURL
) => {
  const subject = "Dazzle - Reset Your Password";

  const text = `
Hello,

We received a request to reset your Dazzle account password.

Click the link below to create a new password:

${resetURL}

This password reset link expires in 10 minutes.

If you did not request a password reset, you can safely ignore this email.

Do not share this link with anyone.

Dazzle Support Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Dazzle Password Reset</title>
</head>

<body style="
  margin:0;
  padding:0;
  background-color:#f5f5f5;
  font-family:Arial,Helvetica,sans-serif;
">

  <table width="100%" cellpadding="0" cellspacing="0"
    style="background-color:#f5f5f5;padding:35px 12px;">
    <tr>
      <td align="center">

        <table width="100%" cellpadding="0" cellspacing="0"
          style="
            max-width:520px;
            background:#ffffff;
            border-radius:12px;
            overflow:hidden;
            border:1px solid #eeeeee;
          ">

          <tr>
            <td align="center"
              style="background:#6b3b0a;padding:28px 20px;">

              <h1 style="
                color:#ffffff;
                margin:0;
                font-size:30px;
                letter-spacing:2px;
              ">
                DAZZLE
              </h1>

              <p style="color:#f3e8d8;margin:8px 0 0;font-size:13px;">
                Your Shopping Destination
              </p>

            </td>
          </tr>

          <tr>
            <td style="padding:35px 28px;">

              <h2 style="color:#222222;font-size:23px;margin:0 0 18px;">
                Reset Your Password
              </h2>

              <p style="color:#555555;font-size:15px;line-height:1.7;">
                Hello,
              </p>

              <p style="color:#555555;font-size:15px;line-height:1.7;">
                We received a request to reset the password
                for your Dazzle account.
              </p>

              <p style="color:#555555;font-size:15px;line-height:1.7;">
                Click the button below to create a new password.
              </p>

              <table width="100%" cellpadding="0" cellspacing="0"
                style="margin:30px 0;">
                <tr>
                  <td align="center">

                    <a href="${resetURL}" target="_blank"
                      style="
                        display:inline-block;
                        background:#6b3b0a;
                        color:#ffffff;
                        text-decoration:none;
                        padding:15px 35px;
                        border-radius:7px;
                        font-size:15px;
                        font-weight:bold;
                      ">
                      Reset Password
                    </a>

                  </td>
                </tr>
              </table>

              <p style="color:#777777;font-size:13px;line-height:1.7;">
                This password reset link will expire in
                <strong>10 minutes</strong>.
              </p>

              <p style="color:#777777;font-size:13px;line-height:1.7;">
                If the button does not work, copy and paste
                the following link into your browser:
              </p>

              <p style="word-break:break-all;font-size:12px;line-height:1.6;">
                <a href="${resetURL}" style="color:#6b3b0a;">
                  ${resetURL}
                </a>
              </p>

              <hr style="
                border:none;
                border-top:1px solid #eeeeee;
                margin:25px 0;
              " />

              <p style="color:#999999;font-size:12px;line-height:1.7;">
                If you did not request a password reset,
                please ignore this email. Your password
                will remain unchanged.
              </p>

              <p style="color:#555555;font-size:14px;margin-top:25px;">
                Best Regards,<br />
                <strong>Dazzle Support Team</strong>
              </p>

            </td>
          </tr>

          <tr>
            <td align="center"
              style="
                background:#fafafa;
                padding:20px;
                border-top:1px solid #eeeeee;
              ">

              <p style="color:#999999;font-size:12px;margin:0;">
                © ${new Date().getFullYear()} Dazzle.
                All rights reserved.
              </p>

              <p style="color:#aaaaaa;font-size:11px;margin:8px 0 0;">
                This is an automated email. Please do not reply.
              </p>

            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>
  `;

  return sendEmail({
    to: email,
    subject,
    html,
    text,
  });
};

// ==========================================
// VERIFY EMAIL CONNECTION
// ==========================================

export const verifyEmailConnection = async () => {
  try {
    if (!SMTP_USER || !SMTP_PASS) {
      throw new Error("SMTP credentials are missing.");
    }

    await transporter.verify();

    console.log("Gmail SMTP connection verified successfully.");

    return true;
  } catch (error) {
    console.error("SMTP verification failed:", error.message);
    throw error;
  }
};

// ==========================================
// DEFAULT EXPORT
// ==========================================

export default transporter;
