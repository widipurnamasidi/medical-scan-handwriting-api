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
import { verifyToken } from "../middlewares/authMiddleware";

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
  ],
  validate,
  activateAccount,
);

router.post(
  "/login",
  [
    body("email").isEmail().withMessage("Format email tidak valid"),
    body("password").notEmpty().withMessage("Password wajib diisi"),
  ],
  validate,
  login,
);

router.get("/me", verifyToken, getProfile);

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

export default router;
