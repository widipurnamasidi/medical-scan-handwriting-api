import nodemailer from "nodemailer";

export interface ActivationDeliveryResult {
  sent: boolean;
  developmentLink?: string;
}

export async function sendActivationEmail(
  toEmail: string,
  activationToken: string,
): Promise<ActivationDeliveryResult> {
  const activationUrl =
    process.env.APP_ACTIVATION_URL || "aplikasiinventaris://activate";
  const activationLink = `${activationUrl}?email=${encodeURIComponent(toEmail)}&token=${encodeURIComponent(activationToken)}`;

  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_USER and SMTP_PASS are required in production.");
    }
    console.log(
      `[SMTP SIMULASI] Tujuan: ${toEmail} | Link Aktivasi: ${activationLink}`,
    );
    return { sent: false, developmentLink: activationLink };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT) || 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: `"Admin Inventaris Klinis" <${process.env.SMTP_USER}>`,
    to: toEmail,
    subject: "Aktivasi Akun Sistem Transkrip Klinis",
    html: `
      <h3>Aktivasi Akun Anda</h3>
      <p>Klik tautan berikut untuk mengatur kata sandi dan mengaktifkan akun:</p>
      <p><a href="${activationLink}">Aktifkan akun</a></p>
      <p>Jika tautan tidak terbuka, gunakan kode aktivasi berikut:</p>
      <h2 style="letter-spacing: 3px;">${activationToken}</h2>
    `,
  });
  return { sent: true };
}
