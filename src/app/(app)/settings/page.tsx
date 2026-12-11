import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/common/skeletons";
import { Panel } from "@/components/common/panel";
import { RunJobButton } from "@/components/settings/run-job-button";
import { ConnectionStatus } from "@/components/settings/connection-status";
import { SettingsForm } from "@/components/settings/settings-form";
import { getAppConfig } from "@/lib/settings/app-config";
import type { SettingsFormValues } from "@/lib/validation/settings";

export const metadata = { title: "ตั้งค่า" };

function percent(value: number) {
  return Math.round(value * 1000) / 10;
}

function Command({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-muted-foreground">
      {children}
    </pre>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  await connection();

  const config = getAppConfig();
  const scoring = config.scoring;

  const initial: SettingsFormValues = {
    provider: config.ai.provider,
    fallbackProvider: config.ai.fallback,
    geminiKeySet: Boolean(config.ai.gemini.apiKey),
    geminiModel: config.ai.gemini.model,
    geminiThinkingBudget: config.ai.gemini.thinkingBudget,
    groqKeySet: Boolean(config.ai.groq.apiKey),
    groqModel: config.ai.groq.model,
    ollamaHost: config.ai.ollama.host,
    ollamaModel: config.ai.ollama.model,
    newsPerSymbol: config.ai.newsPerSymbol,
    maxCallsPerRun: config.ai.maxCallsPerRun,
    finnhubKeySet: Boolean(config.data.finnhubApiKey),
    tiingoKeySet: Boolean(config.data.tiingoApiKey),
    secUserAgent: config.data.secUserAgent ?? "",
    cronSecretSet: Boolean(config.cronSecret),
    demoData: config.demoData,
    weights: {
      fundamentals: percent(scoring.weights.fundamentals),
      valuation: percent(scoring.weights.valuation),
      news: percent(scoring.weights.news),
      technical: percent(scoring.weights.technical),
    },
    thresholds: scoring.thresholds,
    risk: {
      maxPositionWeight: percent(scoring.risk.maxPositionWeight),
      maxSectorWeight: percent(scoring.risk.maxSectorWeight),
      etfCap: percent(scoring.risk.caps.etf),
      etfSectorCap: percent(scoring.risk.caps.etf_sector),
    },
    atrStopMultiple: scoring.priceRules.atrStopMultiple,
    atrTargetMultiple: scoring.priceRules.atrTargetMultiple,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="ตั้งค่า"
        description="แก้ AI, API key, น้ำหนักคะแนน และเพดานความเสี่ยงได้จากหน้านี้ ค่าที่บันทึกจะเก็บใน SQLite และใช้แทน .env"
      />

      <ConnectionStatus />

      <SettingsForm initial={initial} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="ไฟล์ฐานข้อมูล"
          description="ตัวเดียวที่ยังต้องอยู่ใน .env เพราะต้องรู้ตำแหน่งก่อนเปิดฐานข้อมูล"
        >
          <Command>{config.databasePath}</Command>
          <p className="caption-5 pretty mt-3 text-muted-foreground">
            ค่าตั้งอื่นย้ายมาเก็บในฐานข้อมูลนี้แล้ว ถ้าต้องการย้ายไฟล์ฐานข้อมูล
            ให้แก้ DATABASE_PATH ใน .env หรือค่าเริ่มต้น data/investortools.db
          </p>
        </Panel>

        <Panel
          title="งานรายวัน"
          description="ดึงราคาและข่าว วิเคราะห์ด้วย AI ถ้าตั้งค่าไว้ แล้วสร้างสรุปเช้า"
        >
          <RunJobButton />
          <div className="mt-6 flex flex-col gap-3 border-t border-border pt-4">
            <p className="caption-4 text-muted-foreground">หรือรันจากเครื่องมือภายนอก</p>
            <Command>npm run job:daily</Command>
            <Command>{`curl -X POST http://localhost:3000/api/cron/daily -H "authorization: Bearer %CRON_SECRET%"`}</Command>
          </div>
        </Panel>
      </div>

      <Panel title="ความปลอดภัยและขอบเขต">
        <ul className="grid gap-3 md:grid-cols-2">
          <li className="body-6 pretty text-muted-foreground">
            API key ที่บันทึกจากหน้านี้อยู่ใน SQLite ในเครื่อง ไม่ถูกส่งกลับไปที่เบราว์เซอร์
            หน้า settings จะเห็นเพียงสถานะว่าตั้งค่าแล้วหรือยัง
          </li>
          <li className="body-6 pretty text-muted-foreground">
            ค่าที่ไม่ได้กรอกในแอปจะ fallback ไปที่ .env ตามเดิม จึงย้ายมาใช้หน้านี้ทีละส่วนได้
          </li>
          <li className="body-6 pretty text-muted-foreground">
            ระบบอ่านอย่างเดียว ไม่เชื่อมสิทธิ์ซื้อขายและไม่ส่งคำสั่งไปยัง Webull
          </li>
          <li className="body-6 pretty text-muted-foreground">
            ตัวเลขและสัญญาณเป็นเครื่องมือช่วยตัดสินใจ ไม่ใช่คำแนะนำการลงทุน
          </li>
        </ul>
      </Panel>
    </div>
  );
}
