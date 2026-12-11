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

function ollamaSettings() {
  return getAiSettings().ollama;
}

function host() {
  return ollamaSettings().host.replace(/\/$/, "");
}

function modelName() {
  return ollamaSettings().model;
}

async function chatJson(prompt: string): Promise<string> {
  const model = modelName();
  let response: Response;

  try {
    response = await fetch(`${host()}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        options: { temperature: 0.2 },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new AiNotConfiguredError("ollama");
  }

  if (!response.ok) {
    const detail = await response.text();
    throw new AiResponseError(`Ollama ตอบกลับ ${response.status}: ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as { message?: { content?: string } };
  const text = data.message?.content;
  if (!text) throw new AiResponseError("Ollama ไม่ได้ส่งเนื้อหากลับมา");
  return text;
}

export function createOllamaProvider(): AiProvider {
  return {
    id: "ollama",
    model: modelName(),
    // Ollama ทำงานในเครื่อง ไม่ต้องใช้ key จึงถือว่าพร้อมเมื่อมี host
    isConfigured: () => Boolean(ollamaSettings().host),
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
