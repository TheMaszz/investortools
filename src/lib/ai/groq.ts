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

const BASE_URL = "https://api.groq.com/openai/v1/chat/completions";

function groqSettings() {
  return getAiSettings().groq;
}

function apiKey() {
  return groqSettings().apiKey;
}

function modelName() {
  return groqSettings().model;
}

async function chatJson(prompt: string): Promise<string> {
  const key = apiKey();
  if (!key) throw new AiNotConfiguredError("groq");

  const response = await fetch(BASE_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: modelName(),
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new AiResponseError(`Groq ตอบกลับ ${response.status}: ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new AiResponseError("Groq ไม่ได้ส่งเนื้อหากลับมา");
  return text;
}

export function createGroqProvider(): AiProvider {
  return {
    id: "groq",
    model: modelName(),
    isConfigured: () => Boolean(apiKey()),
    async classifyNews(input: NewsInput) {
      return parseJsonWithSchema(await chatJson(newsPrompt(input)), newsClassificationSchema);
    },
    async reviewThesis(input: ThesisInput) {
      return parseJsonWithSchema(await chatJson(thesisPrompt(input)), thesisReviewSchema);
    },
    async digestNews(input: NewsDigestInput) {
      return parseJsonWithSchema(await chatJson(newsDigestPrompt(input)), newsDigestSchema);
    },
  };
}
