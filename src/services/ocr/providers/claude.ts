import {
  getObject,
  getText,
  HANDWRITING_PROMPT,
  postJson,
} from "../http";
import { OcrProvider, OcrProviderError } from "../types";

export const claudeProvider: OcrProvider = {
  id: "claude",
  isConfigured: () => Boolean(process.env.ANTHROPIC_API_KEY),
  async transcribe(image) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new OcrProviderError("claude", "not_configured");
    }

    const response = await postJson(
      "claude",
      "https://api.anthropic.com/v1/messages",
      {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      {
        model: process.env.CLAUDE_MODEL || "claude-sonnet-4-6",
        max_tokens: 2048,
        temperature: 0.1,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: image.mimeType,
                  data: image.buffer.toString("base64"),
                },
              },
              { type: "text", text: HANDWRITING_PROMPT },
            ],
          },
        ],
      },
    );

    const data = getObject(response);
    const content = Array.isArray(data?.content) ? data.content : [];
    const transcript = content
      .map((item) => getText(getObject(item)?.text))
      .filter((text): text is string => text !== null)
      .join("\n");

    if (!transcript) {
      throw new OcrProviderError("claude", "empty_response");
    }
    return transcript;
  },
};
