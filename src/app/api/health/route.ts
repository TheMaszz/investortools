import { connection } from "next/server";
import { getDb } from "@/lib/db/client";
import { getAppConfig } from "@/lib/settings/app-config";

export async function GET() {
  await connection();

  let database: "ok" | "error" = "ok";
  try {
    getDb().prepare("SELECT 1").get();
  } catch {
    database = "error";
  }

  const config = database === "ok" ? getAppConfig() : null;

  return Response.json({
    status: database === "ok" ? "ok" : "degraded",
    time: new Date().toISOString(),
    database,
    dataMode: config ? (config.demoData ? "demo" : "live") : null,
    config: config
      ? {
          databasePath: config.databasePath,
          aiProvider: config.ai.provider,
          aiFallback: config.ai.fallback,
          finnhub: Boolean(config.data.finnhubApiKey),
          tiingo: Boolean(config.data.tiingoApiKey),
          sec: Boolean(config.data.secUserAgent),
          cronSecret: Boolean(config.cronSecret),
          demoData: config.demoData,
        }
      : null,
  });
}
