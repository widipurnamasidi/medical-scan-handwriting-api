import { OcrProviderError, OcrProviderId } from "./types";

const DEFAULT_TIMEOUT_MS = 12_000;
const MAX_TIMEOUT_MS = 30_000;

export function getOcrTimeoutMs(): number {
  const configuredTimeout = Number(process.env.OCR_TIMEOUT_MS);
  if (!Number.isFinite(configuredTimeout) || configuredTimeout <= 0) {
    return DEFAULT_TIMEOUT_MS;
  }

  return Math.min(Math.max(configuredTimeout, 1_000), MAX_TIMEOUT_MS);
}

export async function postJson(
  provider: OcrProviderId,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(getOcrTimeoutMs()),
    });
  } catch (error) {
    const code =
      error instanceof Error && error.name === "TimeoutError"
        ? "timeout"
        : "request_failed";
    throw new OcrProviderError(provider, code);
  }

  if (!response.ok) {
    throw new OcrProviderError(provider, `http_${response.status}`);
  }

  try {
    return await response.json();
  } catch {
    throw new OcrProviderError(provider, "invalid_response");
  }
}

export function getObject(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

export function getText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export const HANDWRITING_PROMPT =
  "Transkripsikan tulisan tangan pada gambar ini secara setia dan mudah dibaca. Pertahankan bahasa, ejaan, angka, tanda baca, urutan, dan pemisah baris aslinya. Jangan menafsirkan isi atau menambahkan saran medis. Jika ada bagian yang benar-benar tidak terbaca, tandai [tidak terbaca]. Kembalikan hanya hasil transkripsi.";
