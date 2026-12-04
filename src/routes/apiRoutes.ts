import {
  Router,
  Request,
  Response,
  NextFunction,
  RequestHandler,
} from "express";
import multer from "multer";
import { body, validationResult } from "express-validator";
import {
  activateAccount,
  login,
  getProfile,
} from "../controllers/authController";
import {
  getOcrProviderStatus,
  getTranscripts,
  scanHandwriting,
} from "../controllers/scanController";
import {
  getAttendanceRecords,
  getAttendanceSettings,
  submitAttendance,
  updateAttendanceSettings,
} from "../controllers/attendanceController";
import {
  createStaffUser,
  getNotifications,
  getUsers,
  markNotificationRead,
  resendStaffActivation,
} from "../controllers/userController";
import {
  authorizeRoles,
  verifyToken,
} from "../middlewares/authMiddleware";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
});

const uploadScanImage: RequestHandler = (req, res, next) => {
  upload.single("image")(req, res, (error?: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (
      error instanceof multer.MulterError &&
      error.code === "LIMIT_FILE_SIZE"
    ) {
      res.status(413).json({ message: "Ukuran gambar maksimal 4 MB." });
      return;
    }

    res.status(400).json({ message: "Gagal membaca file gambar." });
  });
};

const uploadAttendancePhoto: RequestHandler = (req, res, next) => {
  upload.single("photo")(req, res, (error?: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (
      error instanceof multer.MulterError &&
      error.code === "LIMIT_FILE_SIZE"
    ) {
      res.status(413).json({ message: "Ukuran foto maksimal 4 MB." });
      return;
    }

    res.status(400).json({ message: "Gagal membaca file foto." });
  });
};

const validate = (req: Request, res: Response, next: NextFunction): void => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ message: errors.array()[0].msg });
    return;
  }
  next();
};

router.post(
  "/activate",
  [
    body("email").isEmail().withMessage("Format email tidak valid"),
    body("token").notEmpty().withMessage("Kode aktivasi wajib diisi"),
    body("password")
      .isLength({ min: 8, max: 128 })
      .withMessage("Kata sandi harus terdiri dari 8 sampai 128 karakter."),
  ],
  validate,
  activateAccount,
);

router.post(
  "/login",
  [
    body("email")
      .trim()
      .isLength({ min: 3, max: 254 })
      .withMessage("Email atau username wajib diisi."),
    body("password").notEmpty().withMessage("Password wajib diisi"),
  ],
  validate,
  login,
);

router.get("/me", verifyToken, getProfile);

router.get("/users", verifyToken, authorizeRoles("admin"), getUsers);

router.post(
  "/users",
  verifyToken,
  authorizeRoles("admin"),
  body("name").trim().isLength({ min: 1, max: 100 }).withMessage("Nama wajib diisi."),
  body("username")
    .trim()
    .matches(/^[a-zA-Z0-9._-]{3,32}$/)
    .withMessage(
      "Username harus 3-32 karakter: huruf, angka, titik, _ atau -.",
    ),
  body("email").isEmail().normalizeEmail().withMessage("Format email tidak valid."),
  validate,
  createStaffUser,
);

router.post(
  "/users/:id/resend-activation",
  verifyToken,
  authorizeRoles("admin"),
  (req, res, next) => {
    const userId = req.params.id;
    if (typeof userId !== "string" || !/^\d+$/.test(userId)) {
      res.status(400).json({ message: "ID pengguna tidak valid." });
      return;
    }
    next();
  },
  resendStaffActivation,
);

router.get("/notifications", verifyToken, getNotifications);

router.patch(
  "/notifications/:id/read",
  verifyToken,
  (req, res, next) => {
    const notificationId = req.params.id;
    if (
      typeof notificationId !== "string" ||
      !/^\d+$/.test(notificationId)
    ) {
      res.status(400).json({ message: "ID notifikasi tidak valid." });
      return;
    }
    next();
  },
  markNotificationRead,
);

router.post(
  "/scan",
  verifyToken,
  uploadScanImage,
  body("provider")
    .optional()
    .isIn(["auto", "gemini", "qwen", "claude"])
    .withMessage("Provider harus bernilai auto, gemini, qwen, atau claude."),
  validate,
  scanHandwriting,
);

router.get("/scan/providers", verifyToken, getOcrProviderStatus);

router.get("/transcripts", verifyToken, getTranscripts);

router.get("/attendance", verifyToken, getAttendanceRecords);

router.post(
  "/attendance",
  verifyToken,
  authorizeRoles("staff"),
  uploadAttendancePhoto,
  body("session")
    .isIn(["check_in", "check_out"])
    .withMessage("Sesi harus bernilai check_in atau check_out."),
  body("latitude")
    .isFloat({ min: -90, max: 90 })
    .withMessage("Latitude tidak valid.")
    .toFloat(),
  body("longitude")
    .isFloat({ min: -180, max: 180 })
    .withMessage("Longitude tidak valid.")
    .toFloat(),
  body("accuracyMeters")
    .isFloat({ min: 0, max: 1000 })
    .withMessage("Akurasi GPS tidak valid.")
    .toFloat(),
  body("note")
    .optional({ checkFalsy: true })
    .isString()
    .isLength({ max: 500 })
    .withMessage("Catatan maksimal 500 karakter."),
  validate,
  submitAttendance,
);

router.get(
  "/attendance/settings",
  verifyToken,
  authorizeRoles("admin"),
  getAttendanceSettings,
);

router.put(
  "/attendance/settings",
  verifyToken,
  authorizeRoles("admin"),
  body("latitude")
    .isFloat({ min: -90, max: 90 })
    .withMessage("Latitude tidak valid.")
    .toFloat(),
  body("longitude")
    .isFloat({ min: -180, max: 180 })
    .withMessage("Longitude tidak valid.")
    .toFloat(),
  body("radiusMeters")
    .isFloat({ min: 10, max: 5000 })
    .withMessage("Radius kantor harus antara 10 sampai 5000 meter.")
    .toFloat(),
  validate,
  updateAttendanceSettings,
);

export default router;
