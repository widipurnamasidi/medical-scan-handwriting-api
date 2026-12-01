import assert from "node:assert/strict";
import { test } from "node:test";
import { transcribeHandwriting } from "./index";
import {
  OcrAllProvidersFailedError,
  OcrConfigurationError,
  OcrProvider,
} from "./types";

const image = { buffer: Buffer.from("image"), mimeType: "image/png" };

test("auto mode falls back in order and reports the provider used", async () => {
  const providers: OcrProvider[] = [
    {
      id: "gemini",
      isConfigured: () => true,
      transcribe: async () => {
        throw new Error("temporary provider failure");
      },
    },
    {
      id: "qwen",
      isConfigured: () => true,
      transcribe: async () => "hasil transkripsi",
    },
    {
      id: "claude",
      isConfigured: () => true,
      transcribe: async () => "unused",
    },
  ];

  const result = await transcribeHandwriting(image, "auto", providers);

  assert.deepEqual(result, {
    transcript: "hasil transkripsi",
    provider: "qwen",
    failedProviders: ["gemini"],
  });
});

test("explicit provider selection does not fall back", async () => {
  let fallbackCalled = false;
  const providers: OcrProvider[] = [
    {
      id: "gemini",
      isConfigured: () => true,
      transcribe: async () => {
        throw new Error("provider failure");
      },
    },
    {
      id: "qwen",
      isConfigured: () => true,
      transcribe: async () => {
        fallbackCalled = true;
        return "unused";
      },
    },
  ];

  await assert.rejects(
    transcribeHandwriting(image, "gemini", providers),
    OcrAllProvidersFailedError,
  );
  assert.equal(fallbackCalled, false);
});

test("auto mode reports missing provider configuration", async () => {
  const providers: OcrProvider[] = [
    {
      id: "gemini",
      isConfigured: () => false,
      transcribe: async () => "unused",
    },
  ];

  await assert.rejects(
    transcribeHandwriting(image, "auto", providers),
    OcrConfigurationError,
  );
});
