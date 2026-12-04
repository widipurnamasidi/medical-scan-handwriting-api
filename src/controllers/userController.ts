import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import initDB from "../database";
import { AdminUserRow, AuthenticatedRequest, UserRow } from "../types/models";
import { sendActivationEmail } from "../utils/mailer";

function hashActivationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("UNIQUE constraint failed")
  );
}

export const getUsers = async (
  _req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    const db = await initDB();
    const users = await db.all<AdminUserRow[]>(
      `SELECT id, name, username, email, role, group_id, is_active
       FROM users ORDER BY id DESC`,
    );
    res.status(200).json({ data: users });
  } catch (error) {
    console.error("Get users error:", error);
    res.status(500).json({ message: "Gagal mengambil daftar pengguna." });
  }
};

export const createStaffUser = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }

    const { name, username, email } = req.body as {
      name: string;
      username: string;
      email: string;
    };
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();
    const db = await initDB();
    const activationToken = randomBytes(32).toString("hex");
    const unusablePassword = randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(unusablePassword, 12);

    let result;
    try {
      result = await db.run(
        `INSERT INTO users
           (name, username, email, password, role, group_id, is_active,
            activation_token, created_by)
         VALUES (?, ?, ?, ?, 'staff', NULL, 0, ?, ?)`,
        [
          name.trim(),
          normalizedUsername,
          normalizedEmail,
          passwordHash,
          hashActivationToken(activationToken),
          req.user.id,
        ],
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        res.status(409).json({
          message: "Email atau username sudah digunakan.",
        });
        return;
      }
      throw error;
    }

    let delivery;
    try {
      delivery = await sendActivationEmail(normalizedEmail, activationToken);
    } catch (mailError) {
      console.error("Send user activation email error:", mailError);
      await db.run("DELETE FROM users WHERE id = ?", [result.lastID]);
      res.status(503).json({
        message:
          "Email aktivasi gagal dikirim. Periksa konfigurasi SMTP lalu coba lagi.",
      });
      return;
    }

    await db.run(
      `INSERT INTO notifications
         (recipient_user_id, related_user_id, type, title, message, created_at)
       VALUES (?, ?, 'user_invited', 'Undangan pengguna dibuat', ?, ?)`,
      [
        req.user.id,
        result.lastID,
        `Undangan aktivasi telah dikirim ke ${normalizedEmail}.`,
        new Date().toISOString(),
      ],
    );

    const user = await db.get<AdminUserRow>(
      `SELECT id, name, username, email, role, group_id, is_active
       FROM users WHERE id = ?`,
      [result.lastID],
    );
    res.status(201).json({
      message: delivery.sent
        ? "Pengguna dibuat. Tautan aktivasi telah dikirim melalui email."
        : "Akun dibuat tanpa SMTP. Tautan aktivasi simulasi tercatat di log backend.",
      user,
      ...(delivery.developmentLink
        ? { developmentActivationLink: delivery.developmentLink }
        : {}),
    });
  } catch (error) {
    console.error("Create staff user error:", error);
    res.status(500).json({ message: "Gagal membuat akun pengguna." });
  }
};

export const resendStaffActivation = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const userId = Number(req.params.id);
    const db = await initDB();
    const user = await db.get<UserRow>(
      "SELECT * FROM users WHERE id = ? AND role = 'staff' AND is_active = 0",
      [userId],
    );
    if (!user) {
      res.status(404).json({
        message: "Pengguna belum aktif tidak ditemukan.",
      });
      return;
    }

    const activationToken = randomBytes(32).toString("hex");
    await db.run(
      "UPDATE users SET activation_token = ? WHERE id = ?",
      [hashActivationToken(activationToken), user.id],
    );
    const delivery = await sendActivationEmail(user.email, activationToken);
    res.status(200).json({
      message: delivery.sent
        ? "Tautan aktivasi baru berhasil dikirim."
        : "Tautan simulasi baru tercatat di log backend.",
    });
  } catch (error) {
    console.error("Resend activation email error:", error);
    res.status(503).json({
      message: "Gagal mengirim email aktivasi. Periksa konfigurasi SMTP.",
    });
  }
};

export const getNotifications = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }
    const db = await initDB();
    const notifications = await db.all<
      {
        id: number;
        related_user_id: number | null;
        type: string;
        title: string;
        message: string;
        read_at: string | null;
        created_at: string;
      }[]
    >(
      `SELECT id, related_user_id, type, title, message, read_at, created_at
       FROM notifications WHERE recipient_user_id = ?
       ORDER BY created_at DESC LIMIT 100`,
      [req.user.id],
    );
    res.status(200).json({
      data: notifications,
      unreadCount: notifications.filter((item) => item.read_at === null).length,
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    res.status(500).json({ message: "Gagal mengambil notifikasi." });
  }
};

export const markNotificationRead = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }
    const notificationId = Number(req.params.id);
    const db = await initDB();
    const result = await db.run(
      `UPDATE notifications SET read_at = ?
       WHERE id = ? AND recipient_user_id = ? AND read_at IS NULL`,
      [new Date().toISOString(), notificationId, req.user.id],
    );
    if (!result.changes) {
      const notification = await db.get<{ id: number }>(
        "SELECT id FROM notifications WHERE id = ? AND recipient_user_id = ?",
        [notificationId, req.user.id],
      );
      if (!notification) {
        res.status(404).json({ message: "Notifikasi tidak ditemukan." });
        return;
      }
    }
    res.status(200).json({ message: "Notifikasi telah dibaca." });
  } catch (error) {
    console.error("Mark notification read error:", error);
    res.status(500).json({ message: "Gagal memperbarui notifikasi." });
  }
};
