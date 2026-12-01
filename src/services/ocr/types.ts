export const OCR_PROVIDER_IDS = ["gemini", "qwen", "claude"] as const;

export type OcrProviderId = (typeof OCR_PROVIDER_IDS)[number];
export type OcrProviderSelection = OcrProviderId | "auto";

export interface OcrImage {
  buffer: Buffer;
  mimeType: string;
}

export interface OcrProvider {
  id: OcrProviderId;
  isConfigured(): boolean;
  transcribe(image: OcrImage): Promise<string>;
}

export interface OcrResult {
  transcript: string;
  provider: OcrProviderId;
  failedProviders: OcrProviderId[];
}

export class OcrProviderError extends Error {
  constructor(
    readonly provider: OcrProviderId,
    readonly code: string,
  ) {
    super(`OCR provider ${provider} failed (${code}).`);
    this.name = "OcrProviderError";
  }
}

export class OcrConfigurationError extends Error {
  constructor(readonly provider?: OcrProviderId) {
    super(
      provider
        ? `OCR provider ${provider} is not configured.`
        : "No OCR provider is configured.",
    );
    this.name = "OcrConfigurationError";
  }
}

export class OcrAllProvidersFailedError extends Error {
  constructor(readonly failedProviders: OcrProviderId[]) {
    super("All configured OCR providers failed.");
    this.name = "OcrAllProvidersFailedError";
  }
}
