import { Response } from "express";
import { v2 as cloudinary } from "cloudinary";
import initDB from "../database";
import {
  AttendanceRow,
  AttendanceSession,
  AttendanceSettingsRow,
  AuthenticatedRequest,
} from "../types/models";
import { distanceInMeters } from "../utils/attendance";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function hasOfficeLocation(
  settings: AttendanceSettingsRow | undefined,
): settings is AttendanceSettingsRow & {
  latitude: number;
  longitude: number;
} {
  return (
    settings !== undefined &&
    settings.latitude !== null &&
    settings.longitude !== null
  );
}

export const getAttendanceRecords = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }

    const db = await initDB();
    const settings = await db.get<AttendanceSettingsRow>(
      "SELECT latitude, longitude, radius_meters FROM attendance_settings WHERE id = 1",
    );
    const records =
      req.user.role === "admin"
        ? await db.all<AttendanceRow[]>(
            `SELECT attendance_records.*, users.name AS user_name
             FROM attendance_records
             JOIN users ON users.id = attendance_records.user_id
             ORDER BY attendance_records.created_at DESC
             LIMIT 200`,
          )
        : await db.all<AttendanceRow[]>(
            `SELECT attendance_records.*, users.name AS user_name
             FROM attendance_records
             JOIN users ON users.id = attendance_records.user_id
             WHERE attendance_records.user_id = ?
             ORDER BY attendance_records.created_at DESC
             LIMIT 60`,
            [req.user.id],
          );

    res.status(200).json({
      data: records,
      officeConfigured: hasOfficeLocation(settings),
      radiusMeters: settings?.radius_meters ?? null,
    });
  } catch (error) {
    console.error("Get attendance records error:", error);
    res.status(500).json({ message: "Gagal mengambil data absensi." });
  }
};

export const getAttendanceSettings = async (
  _req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    const db = await initDB();
    const settings = await db.get<
      AttendanceSettingsRow & { updated_at: string }
    >(
      "SELECT latitude, longitude, radius_meters, updated_at FROM attendance_settings WHERE id = 1",
    );

    res.status(200).json({
      settings: settings ?? {
        latitude: null,
        longitude: null,
        radius_meters: 100,
        updated_at: null,
      },
    });
  } catch (error) {
    console.error("Get attendance settings error:", error);
    res.status(500).json({ message: "Gagal mengambil pengaturan kantor." });
  }
};

export const updateAttendanceSettings = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }

    const { latitude, longitude, radiusMeters } = req.body as {
      latitude: number;
      longitude: number;
      radiusMeters: number;
    };
    const db = await initDB();
    await db.run(
      `INSERT INTO attendance_settings
         (id, latitude, longitude, radius_meters, updated_by, updated_at)
       VALUES (1, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         latitude = excluded.latitude,
         longitude = excluded.longitude,
         radius_meters = excluded.radius_meters,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`,
      [
        latitude,
        longitude,
        radiusMeters,
        req.user.id,
        new Date().toISOString(),
      ],
    );

    res.status(200).json({
      message: "Lokasi kantor berhasil diperbarui.",
      settings: { latitude, longitude, radius_meters: radiusMeters },
    });
  } catch (error) {
    console.error("Update attendance settings error:", error);
    res.status(500).json({ message: "Gagal memperbarui pengaturan kantor." });
  }
};

export const submitAttendance = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }

    if (req.file && !ALLOWED_IMAGE_TYPES.has(req.file.mimetype)) {
      res.status(415).json({
        message: "Format foto harus JPEG, PNG, atau WebP.",
      });
      return;
    }

    const session = req.body.session as AttendanceSession;
    const latitude = Number(req.body.latitude);
    const longitude = Number(req.body.longitude);
    const accuracyMeters = Number(req.body.accuracyMeters);
    const note =
      typeof req.body.note === "string" ? req.body.note.trim() || null : null;
    const db = await initDB();
    const settings = await db.get<AttendanceSettingsRow>(
      "SELECT latitude, longitude, radius_meters FROM attendance_settings WHERE id = 1",
    );

    if (!hasOfficeLocation(settings)) {
      res.status(409).json({
        message: "Lokasi kantor belum diatur oleh admin.",
        code: "OFFICE_LOCATION_NOT_CONFIGURED",
      });
      return;
    }

    if (accuracyMeters > 100) {
      res.status(422).json({
        message:
          "Akurasi GPS terlalu rendah. Aktifkan lokasi presisi lalu coba lagi.",
        code: "GPS_ACCURACY_INSUFFICIENT",
      });
      return;
    }

    const distance = distanceInMeters(
      latitude,
      longitude,
      settings.latitude,
      settings.longitude,
    );
    if (distance + accuracyMeters > settings.radius_meters) {
      res.status(403).json({
        message: "Absensi hanya dapat dilakukan di area kantor.",
        code: "OUTSIDE_OFFICE_RADIUS",
      });
      return;
    }

    let photoUrl: string | null = null;
    if (req.file) {
      const cloudinarySettings = [
        process.env.CLOUDINARY_CLOUD_NAME,
        process.env.CLOUDINARY_API_KEY,
        process.env.CLOUDINARY_API_SECRET,
      ];
      const hasCloudinaryConfig = cloudinarySettings.every(Boolean);
      if (!hasCloudinaryConfig) {
        res.status(503).json({
          message: "Penyimpanan foto belum dikonfigurasi di server.",
          code: "IMAGE_STORAGE_NOT_CONFIGURED",
        });
        return;
      }

      const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`;
      const uploaded = await cloudinary.uploader.upload(dataUri, {
        folder: "attendance",
        resource_type: "image",
      });
      photoUrl = uploaded.secure_url;
    }

    const now = new Date();
    const attendanceDate = now.toISOString().slice(0, 10);
    const createdAt = now.toISOString();

    await db.exec("BEGIN IMMEDIATE");
    try {
      if (session === "check_out") {
        const checkIn = await db.get<{ id: number }>(
          `SELECT id FROM attendance_records
           WHERE user_id = ? AND attendance_date = ? AND session_type = 'check_in'`,
          [req.user.id, attendanceDate],
        );
        if (!checkIn) {
          await db.exec("ROLLBACK");
          res.status(409).json({
            message: "Absen Masuk terlebih dahulu sebelum Absen Pulang.",
            code: "CHECK_IN_REQUIRED",
          });
          return;
        }
      }

      const existing = await db.get<{ id: number }>(
        `SELECT id FROM attendance_records
         WHERE user_id = ? AND attendance_date = ? AND session_type = ?`,
        [req.user.id, attendanceDate, session],
      );
      if (existing) {
        await db.exec("ROLLBACK");
        res.status(409).json({
          message: "Sesi absensi ini sudah tercatat hari ini.",
          code: "ATTENDANCE_ALREADY_RECORDED",
        });
        return;
      }

      const result = await db.run(
        `INSERT INTO attendance_records
           (user_id, session_type, attendance_date, latitude, longitude,
            accuracy_meters, photo_url, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          session,
          attendanceDate,
          latitude,
          longitude,
          accuracyMeters,
          photoUrl,
          note,
          createdAt,
        ],
      );
      await db.exec("COMMIT");

      res.status(201).json({
        message:
          session === "check_in"
            ? "Absen Masuk berhasil dicatat."
            : "Absen Pulang berhasil dicatat.",
        data: {
          id: result.lastID,
          session_type: session,
          attendance_date: attendanceDate,
          latitude,
          longitude,
          accuracy_meters: accuracyMeters,
          photo_url: photoUrl,
          note,
          created_at: createdAt,
        },
      });
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    console.error("Submit attendance error:", error);
    res.status(502).json({ message: "Gagal menyimpan data absensi." });
  }
};
