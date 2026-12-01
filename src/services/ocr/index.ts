import { claudeProvider } from "./providers/claude";
import { geminiProvider } from "./providers/gemini";
import { qwenProvider } from "./providers/qwen";
import {
  OcrAllProvidersFailedError,
  OcrConfigurationError,
  OcrImage,
  OcrProvider,
  OcrProviderId,
  OcrProviderSelection,
  OcrResult,
} from "./types";

export { OCR_PROVIDER_IDS } from "./types";
export type { OcrProviderId, OcrProviderSelection, OcrResult } from "./types";

const providers: OcrProvider[] = [
  geminiProvider,
  qwenProvider,
  claudeProvider,
];

export function getOcrProviders() {
  return providers.map(({ id, isConfigured }) => ({
    id,
    available: isConfigured(),
  }));
}

export async function transcribeHandwriting(
  image: OcrImage,
  selection: OcrProviderSelection = "auto",
  providerRegistry: readonly OcrProvider[] = providers,
): Promise<OcrResult> {
  const selectedProviders = selection === "auto"
    ? providerRegistry.filter((provider) => provider.isConfigured())
    : providerRegistry.filter((provider) => provider.id === selection);

  if (selectedProviders.length === 0) {
    throw new OcrConfigurationError(
      selection === "auto" ? undefined : selection,
    );
  }
  if (selection !== "auto" && !selectedProviders[0].isConfigured()) {
    throw new OcrConfigurationError(selection);
  }

  const failedProviders: OcrProviderId[] = [];
  for (const provider of selectedProviders) {
    try {
      const transcript = await provider.transcribe(image);
      return { transcript, provider: provider.id, failedProviders };
    } catch {
      failedProviders.push(provider.id);
      if (selection !== "auto") {
        throw new OcrAllProvidersFailedError(failedProviders);
      }
    }
  }

  throw new OcrAllProvidersFailedError(failedProviders);
}
