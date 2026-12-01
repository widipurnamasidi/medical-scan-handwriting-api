import { Response } from "express";
import { v2 as cloudinary } from "cloudinary";
import initDB from "../database";
import { AuthenticatedRequest, TranscriptRow } from "../types/models";
import {
  getOcrProviders,
  OCR_PROVIDER_IDS,
  transcribeHandwriting,
} from "../services/ocr";
import {
  OcrAllProvidersFailedError,
  OcrConfigurationError,
  OcrProviderSelection,
} from "../services/ocr/types";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const getOcrProviderStatus = (
  _req: AuthenticatedRequest,
  res: Response,
): void => {
  res.status(200).json({ providers: getOcrProviders() });
};

export const scanHandwriting = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.file || !req.file.buffer) {
      res.status(400).json({ message: "Foto dokumen wajib diunggah." });
      return;
    }

    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.has(req.file.mimetype)) {
      res.status(415).json({
        message: "Format foto harus JPEG, PNG, atau WebP.",
      });
      return;
    }

    const selectionValue: unknown = req.body?.provider ?? "auto";
    const selectedProvider = OCR_PROVIDER_IDS.find(
      (provider) => provider === selectionValue,
    );
    let selection: OcrProviderSelection;
    if (selectionValue === "auto") {
      selection = "auto";
    } else if (selectedProvider) {
      selection = selectedProvider;
    } else {
      res.status(400).json({
        message: "Provider harus bernilai auto, gemini, qwen, atau claude.",
      });
      return;
    }

    const cloudinarySettings = [
      process.env.CLOUDINARY_CLOUD_NAME,
      process.env.CLOUDINARY_API_KEY,
      process.env.CLOUDINARY_API_SECRET,
    ];
    const hasCloudinaryConfig = cloudinarySettings.every(Boolean);
    if (cloudinarySettings.some(Boolean) && !hasCloudinaryConfig) {
      res.status(503).json({
        message: "Konfigurasi penyimpanan gambar belum lengkap.",
        code: "IMAGE_STORAGE_MISCONFIGURED",
      });
      return;
    }

    const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`;
    const [ocrResult, cloudUpload] = await Promise.all([
      transcribeHandwriting(
        { buffer: req.file.buffer, mimeType: req.file.mimetype },
        selection,
      ),
      hasCloudinaryConfig
        ? cloudinary.uploader.upload(dataUri, {
            folder: "scan-transkrip",
            resource_type: "image",
          })
        : Promise.resolve(null),
    ]);

    const imageUrl = cloudUpload?.secure_url ?? null;
    const db = await initDB();
    await db.run(
      "INSERT INTO transcripts (user_id, image_url, transcript_text) VALUES (?, ?, ?)",
      [req.user.id, imageUrl, ocrResult.transcript],
    );

    res.status(200).json({
      message: "Tulisan tangan berhasil ditranskripsikan.",
      imageUrl,
      transcript: ocrResult.transcript,
      provider: ocrResult.provider,
      failedProviders: ocrResult.failedProviders,
    });
  } catch (error) {
    if (error instanceof OcrConfigurationError) {
      res.status(503).json({
        message: error.provider
          ? `Provider ${error.provider} belum dikonfigurasi.`
          : "Belum ada provider OCR yang dikonfigurasi.",
        code: "OCR_PROVIDER_NOT_CONFIGURED",
      });
      return;
    }

    if (error instanceof OcrAllProvidersFailedError) {
      console.error("OCR providers failed:", error.failedProviders);
      res.status(502).json({
        message: "Semua provider OCR gagal memproses gambar.",
        code: "OCR_PROVIDERS_FAILED",
        failedProviders: error.failedProviders,
      });
      return;
    }

    console.error("Scan processing failed:", error);
    res.status(502).json({
      message: "Gagal memproses gambar. Silakan coba kembali.",
      code: "SCAN_PROCESSING_FAILED",
    });
  }
};

export const getTranscripts = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Sesi pengguna tidak valid." });
      return;
    }

    const db = await initDB();

    const rows =
      req.user.role === "admin"
        ? await db.all<TranscriptRow[]>(
            "SELECT * FROM transcripts ORDER BY id DESC",
          )
        : await db.all<TranscriptRow[]>(
            "SELECT * FROM transcripts WHERE user_id = ? ORDER BY id DESC",
            [req.user.id],
          );

    res.status(200).json({ data: rows });
  } catch (error) {
    console.error("Get transcripts error:", error);
    res.status(500).json({ message: "Gagal mengambil data transkrip." });
  }
};
