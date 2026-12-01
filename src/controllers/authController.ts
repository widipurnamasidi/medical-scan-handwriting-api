import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import initDB from "../database";
import {
  AuthenticatedRequest,
  JwtUserPayload,
  toUserDTO,
  UserRow,
} from "../types/models";
import { getJwtSecret } from "../utils/jwtSecret";

export const activateAccount = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { email, token } = req.body as { email: string; token: string };
    const db = await initDB();

    const user = await db.get<UserRow>(
      "SELECT * FROM users WHERE email = ? AND activation_token = ?",
      [email, token],
    );

    if (!user) {
      res.status(400).json({
        message: "Kode aktivasi salah atau email tidak ditemukan.",
      });
      return;
    }

    await db.run(
      "UPDATE users SET is_active = 1, activation_token = NULL WHERE id = ?",
      [user.id],
    );

    res.json({ message: "Akun berhasil diaktifkan! Silakan login." });
  } catch (error) {
    console.error("Activate error:", error);
    res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const db = await initDB();

    const user = await db.get<UserRow>(
      "SELECT * FROM users WHERE email = ? LIMIT 1",
      [email],
    );

    if (!user) {
      res.status(401).json({ message: "Email atau password salah." });
      return;
    }

    const isPasswordMatch = user.password.startsWith("$2")
      ? await bcrypt.compare(password, user.password)
      : password === user.password;

    if (!isPasswordMatch) {
      res.status(401).json({ message: "Email atau password salah." });
      return;
    }

    if (user.is_active === 0) {
      res.status(403).json({
        message:
          "Akun belum aktif. Silakan cek email untuk aktivasi terlebih dahulu.",
        needActivation: true,
      });
      return;
    }

    const payload: JwtUserPayload = {
      id: user.id,
      email: user.email,
      role: user.role,
    };

    const token = jwt.sign(payload, getJwtSecret(), { expiresIn: "1d" });

    res.json({
      message: "Login berhasil",
      token,
      user: toUserDTO(user),
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

export const getProfile = (req: AuthenticatedRequest, res: Response): void => {
  res.status(200).json({ user: req.user });
};
