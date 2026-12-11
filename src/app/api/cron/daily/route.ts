import { runDailyJob } from "@/lib/jobs/daily";
import { getAppConfig } from "@/lib/settings/app-config";

async function handle(request: Request) {
  const secret = getAppConfig().cronSecret;
  if (secret) {
    const authorization = request.headers.get("authorization");
    if (authorization !== `Bearer ${secret}`) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  try {
    const report = await runDailyJob();
    return Response.json(report, {
      status: report.status === "partial" ? 207 : 200,
    });
  } catch (error) {
    return Response.json(
      {
        error: "งานรายวันล้มเหลว",
        detail: error instanceof Error ? error.message : "unknown error",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  return handle(request);
}

/** เปิดให้ Task Scheduler เรียกด้วย GET ได้สะดวก แต่ยังต้องมี secret เมื่อตั้งไว้ */
export async function GET(request: Request) {
  return handle(request);
}
