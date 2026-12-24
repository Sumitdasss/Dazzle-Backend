
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",

  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const sendEmail = async ({ to, subject, html, text }) => {
  return transporter.sendMail({
    from: `"Dazzle Support" <${process.env.MAIL_FROM || process.env.SMTP_USER}>`,
    to,
    subject,
    html,
    text,
  });
};

export const sendPasswordResetOTP = async (email, otp) => {
  return sendEmail({
    to: email,
    subject: "Dazzle - Password Reset OTP",
    text: `Your password reset OTP is ${otp}. It expires in 10 minutes.`,
    html: `
      <div style="font-family:Arial;padding:25px">
        <h2 style="color:#6b3b0a">Dazzle Password Reset</h2>
        <p>Your password reset verification code is:</p>
        <h1 style="letter-spacing:8px">${otp}</h1>
        <p>This OTP expires in 10 minutes.</p>
        <p>If you did not request this, ignore this email.</p>
      </div>
    `,
  });
};

export const verifyEmailConnection = async () => {
  return transporter.verify();
};

export default transporter;
