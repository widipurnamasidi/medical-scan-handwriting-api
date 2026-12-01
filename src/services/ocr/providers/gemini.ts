import {
  getObject,
  getText,
  HANDWRITING_PROMPT,
  postJson,
} from "../http";
import { OcrProvider, OcrProviderError } from "../types";

const GEMINI_API_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";

export const geminiProvider: OcrProvider = {
  id: "gemini",
  isConfigured: () => Boolean(process.env.GEMINI_API_KEY),
  async transcribe(image) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new OcrProviderError("gemini", "not_configured");
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const response = await postJson(
      "gemini",
      `${GEMINI_API_URL}/${encodeURIComponent(model)}:generateContent`,
      { "x-goog-api-key": apiKey },
      {
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: image.mimeType,
                  data: image.buffer.toString("base64"),
                },
              },
              { text: HANDWRITING_PROMPT },
            ],
          },
        ],
        generationConfig: { temperature: 0.1 },
      },
    );

    const data = getObject(response);
    const candidates = Array.isArray(data?.candidates)
      ? data.candidates
      : [];
    const candidate = getObject(candidates[0]);
    const content = getObject(candidate?.content);
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    const transcript = parts
      .map((part) => getText(getObject(part)?.text))
      .filter((text): text is string => text !== null)
      .join("\n");

    if (!transcript) {
      throw new OcrProviderError("gemini", "empty_response");
    }
    return transcript;
  },
};
