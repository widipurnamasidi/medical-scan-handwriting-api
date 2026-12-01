import {
  getObject,
  getText,
  HANDWRITING_PROMPT,
  postJson,
} from "../http";
import { OcrProvider, OcrProviderError } from "../types";

type QwenConfig = {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
};

function getQwenConfig(): QwenConfig | null {
  const provider = (process.env.QWEN_PROVIDER || "openrouter").toLowerCase();

  if (provider === "openrouter" && process.env.OPENROUTER_API_KEY) {
    return {
      apiKey: process.env.OPENROUTER_API_KEY,
      baseUrl: "https://openrouter.ai/api/v1",
      defaultModel: "qwen/qwen2.5-vl-72b-instruct",
    };
  }

  if (provider === "dashscope" && process.env.DASHSCOPE_API_KEY) {
    return {
      apiKey: process.env.DASHSCOPE_API_KEY,
      baseUrl:
        process.env.DASHSCOPE_BASE_URL ||
        "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
      defaultModel: "qwen-vl-max",
    };
  }

  return null;
}

export const qwenProvider: OcrProvider = {
  id: "qwen",
  isConfigured: () => getQwenConfig() !== null,
  async transcribe(image) {
    const config = getQwenConfig();
    if (!config) {
      throw new OcrProviderError("qwen", "not_configured");
    }

    const response = await postJson(
      "qwen",
      `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`,
      { authorization: `Bearer ${config.apiKey}` },
      {
        model: process.env.QWEN_MODEL || config.defaultModel,
        temperature: 0.1,
        max_tokens: 2048,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:${image.mimeType};base64,${image.buffer.toString("base64")}`,
                },
              },
              { type: "text", text: HANDWRITING_PROMPT },
            ],
          },
        ],
      },
    );

    const data = getObject(response);
    const choices = Array.isArray(data?.choices) ? data.choices : [];
    const choice = getObject(choices[0]);
    const message = getObject(choice?.message);
    const transcript = getText(message?.content);

    if (!transcript) {
      throw new OcrProviderError("qwen", "empty_response");
    }
    return transcript;
  },
};
