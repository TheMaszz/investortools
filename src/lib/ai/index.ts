import { createGeminiProvider } from "./gemini";
import { createGroqProvider } from "./groq";
import { createOllamaProvider } from "./ollama";
import {
  type AiProvider,
  type NewsDigestInput,
  type NewsInput,
  type ThesisInput,
} from "./types";
import type { AiProviderId } from "@/lib/env";
import { getAiSettings } from "@/lib/settings/app-config";

const factories: Record<AiProviderId, () => AiProvider> = {
  gemini: createGeminiProvider,
  ollama: createOllamaProvider,
  groq: createGroqProvider,
};

export function getAiProvider(id: AiProviderId = getAiSettings().provider): AiProvider {
  return factories[id]();
}

export function getAiProviderStatus() {
  return (Object.keys(factories) as AiProviderId[]).map((id) => {
    const provider = factories[id]();
    return { id, model: provider.model, configured: provider.isConfigured() };
  });
}

/**
 * ลอง provider หลักก่อน ถ้าไม่พร้อมหรือ error ให้ลองตัวสำรอง
 * จุดเดียวที่ธุรกิจเรียก AI จึงสลับ Gemini, Ollama, Groq ได้โดยแก้ env
 */
export async function withAiFallback<T>(
  run: (provider: AiProvider) => Promise<T>,
): Promise<{ value: T; providerId: AiProviderId; model: string; fellBack: boolean }> {
  const ai = getAiSettings();
  const primaryId = ai.provider;
  const fallbackId = ai.fallback;
  const order: AiProviderId[] = [primaryId, fallbackId].filter(
    (id, index, list) => list.indexOf(id) === index,
  );

  let firstError: unknown = null;
  const fallbackErrors: string[] = [];

  for (const [index, id] of order.entries()) {
    const provider = factories[id]();
    if (!provider.isConfigured()) {
      fallbackErrors.push(`${id}: ยังไม่ได้ตั้งค่า`);
      continue;
    }

    try {
      const value = await run(provider);
      return { value, providerId: id, model: provider.model, fellBack: index > 0 };
    } catch (error) {
      // เก็บ error ของ provider หลักไว้รายงาน ไม่ให้ error ของตัวสำรองกลบสาเหตุจริง
      if (!firstError) firstError = error;
      fallbackErrors.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (firstError instanceof Error) throw firstError;
  if (fallbackErrors.length > 0) throw new Error(fallbackErrors.join(" | "));
  throw new Error("ไม่มี AI provider ที่พร้อมใช้งาน");
}

export async function classifyNews(input: NewsInput) {
  return withAiFallback((provider) => provider.classifyNews(input));
}

export async function digestNews(input: NewsDigestInput) {
  return withAiFallback((provider) => provider.digestNews(input));
}

export async function reviewThesis(input: ThesisInput) {
  return withAiFallback((provider) => provider.reviewThesis(input));
}
