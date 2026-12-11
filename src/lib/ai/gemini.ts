import {
  newsClassificationSchema,
  newsDigestSchema,
  parseJsonWithSchema,
  thesisReviewSchema,
} from "./json";
import { newsDigestPrompt, newsPrompt, SYSTEM_PROMPT, thesisPrompt } from "./prompts";
import {
  AiNotConfiguredError,
  AiResponseError,
  type AiProvider,
  type NewsDigestInput,
  type NewsInput,
  type ThesisInput,
} from "./types";
import { getAiSettings } from "@/lib/settings/app-config";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

function geminiSettings() {
  return getAiSettings().gemini;
}

function apiKey() {
  return geminiSettings().apiKey;
}

function thinkingBudget(): number {
  return geminiSettings().thinkingBudget;
}

function buildBody(prompt: string, withThinkingConfig: boolean) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      ...(withThinkingConfig
        ? { thinkingConfig: { thinkingBudget: thinkingBudget() } }
        : {}),
    },
  };
}

async function sendGenerate(key: string, model: string, prompt: string, withThinkingConfig: boolean) {
  return fetch(`${BASE_URL}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify(buildBody(prompt, withThinkingConfig)),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });
}

async function generateJson(prompt: string): Promise<string> {
  const key = apiKey();
  if (!key) throw new AiNotConfiguredError("gemini");

  const model = geminiSettings().model;
  let response = await sendGenerate(key, model, prompt, true);

  // โมเดลรุ่นเก่าหรือรุ่น Pro บางตัวไม่รับ thinkingConfig → ลองใหม่แบบไม่ส่งค่านี้
  if (response.status === 400) {
    await response.body?.cancel();
    response = await sendGenerate(key, model, prompt, false);
  }

  if (!response.ok) {
    const detail = await response.text();
    if (response.status === 429) {
      const retrySeconds = /"retryDelay"\s*:\s*"(\d+)s"/.exec(detail)?.[1];
      const hint =
        retrySeconds != null
          ? ` ลองใหม่ในอีก ~${Math.ceil(Number(retrySeconds) / 60)} นาที`
          : "";
      throw new AiResponseError(
        `Gemini ถึงโควตาการใช้งานแล้ว (429)${hint} · เปลี่ยน GEMINI_MODEL หรือเปิด billing แล้วลองใหม่`,
      );
    }
    throw new AiResponseError(`Gemini ตอบกลับ ${response.status}: ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("");

  if (!text) throw new AiResponseError("Gemini ไม่ได้ส่งเนื้อหากลับมา");
  return text;
}

export function createGeminiProvider(): AiProvider {
  return {
    id: "gemini",
    model: geminiSettings().model,
    isConfigured: () => Boolean(apiKey()),
    async classifyNews(input: NewsInput) {
      return parseJsonWithSchema(await generateJson(newsPrompt(input)), newsClassificationSchema);
    },
    async reviewThesis(input: ThesisInput) {
      return parseJsonWithSchema(await generateJson(thesisPrompt(input)), thesisReviewSchema);
    },
    async digestNews(input: NewsDigestInput) {
      return parseJsonWithSchema(await generateJson(newsDigestPrompt(input)), newsDigestSchema);
    },
  };
}
