"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/common/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveSettingsAction } from "@/app/(app)/settings/actions";
import { SETTING_KEYS as K } from "@/config/settings-keys";
import { cn } from "@/lib/utils";
import type {
  SettingsFormState,
  SettingsFormValues,
} from "@/lib/validation/settings";

const initialState: SettingsFormState = { ok: false };

const selectClass =
  "w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground transition-colors duration-300 ease-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:text-sm";

const PROVIDERS = [
  { id: "gemini", label: "Gemini (Google)" },
  { id: "ollama", label: "Ollama (ในเครื่อง)" },
  { id: "groq", label: "Groq" },
] as const;

function Field({
  label,
  htmlFor,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="caption-1 text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="caption-5 pretty text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function NumberField({
  id,
  name,
  label,
  defaultValue,
  min,
  max,
  step = 0.1,
  suffix,
  hint,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  hint?: string;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          required
          defaultValue={defaultValue}
          className={suffix ? "pr-8" : undefined}
        />
        {suffix ? (
          <span className="caption-4 pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </div>
    </Field>
  );
}

function SecretField({
  id,
  name,
  label,
  configured,
  hint,
}: {
  id: string;
  name: string;
  label: string;
  configured: boolean;
  hint?: string;
}) {
  return (
    <Field
      label={label}
      htmlFor={id}
      hint={
        hint ??
        (configured
          ? "ตั้งค่าไว้แล้ว · เว้นว่างเพื่อคงค่าเดิม"
          : "ยังไม่ได้ตั้งค่า · เว้นว่างถ้ายังไม่ใช้")
      }
    >
      <Input
        id={id}
        name={name}
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder={configured ? "•••••••• (คงค่าเดิม)" : "วางค่าที่นี่"}
      />
    </Field>
  );
}

export function SettingsForm({ initial }: { initial: SettingsFormValues }) {
  const [state, formAction, pending] = useActionState(
    async (previous: SettingsFormState, formData: FormData) => {
      const result = await saveSettingsAction(previous, formData);
      if (result.ok) {
        toast.success(result.message ?? "บันทึกการตั้งค่าแล้ว");
      } else if (result.error) {
        toast.error(result.error);
      }
      return result;
    },
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Panel
        title="AI"
        description="เลือก provider และใส่ key ได้จากหน้านี้ ค่าที่บันทึกจะทับค่าใน .env"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="AI หลัก" htmlFor="ai-provider">
            <select
              id="ai-provider"
              name={K.aiProvider}
              defaultValue={initial.provider}
              className={selectClass}
            >
              {PROVIDERS.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="AI สำรอง"
            htmlFor="ai-fallback"
            hint="ถ้า provider หลักล้มเหลว ระบบจะลองตัวนี้ต่ออัตโนมัติ"
          >
            <select
              id="ai-fallback"
              name={K.aiFallbackProvider}
              defaultValue={initial.fallbackProvider}
              className={selectClass}
            >
              {PROVIDERS.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.label}
                </option>
              ))}
            </select>
          </Field>

          <SecretField
            id="gemini-key"
            name={K.geminiApiKey}
            label="Gemini API key"
            configured={initial.geminiKeySet}
          />

          <Field label="Gemini model" htmlFor="gemini-model">
            <Input
              id="gemini-model"
              name={K.geminiModel}
              defaultValue={initial.geminiModel}
              placeholder="gemini-flash-lite-latest"
            />
          </Field>

          <SecretField
            id="groq-key"
            name={K.groqApiKey}
            label="Groq API key"
            configured={initial.groqKeySet}
          />

          <Field label="Groq model" htmlFor="groq-model">
            <Input
              id="groq-model"
              name={K.groqModel}
              defaultValue={initial.groqModel}
              placeholder="llama-3.3-70b-versatile"
            />
          </Field>

          <Field label="Ollama host" htmlFor="ollama-host">
            <Input
              id="ollama-host"
              name={K.ollamaHost}
              defaultValue={initial.ollamaHost}
              placeholder="http://127.0.0.1:11434"
            />
          </Field>

          <Field label="Ollama model" htmlFor="ollama-model">
            <Input
              id="ollama-model"
              name={K.ollamaModel}
              defaultValue={initial.ollamaModel}
              placeholder="qwen3:4b"
            />
          </Field>

          <NumberField
            id="gemini-thinking"
            name={K.geminiThinkingBudget}
            label="Gemini thinking budget"
            defaultValue={initial.geminiThinkingBudget}
            min={0}
            max={100000}
            step={1}
            hint="0 = ปิด thinking ทำให้ตอบเร็วขึ้น"
          />

          <NumberField
            id="news-per-symbol"
            name={K.newsPerSymbol}
            label="ข่าวต่อหุ้นต่อรอบ"
            defaultValue={initial.newsPerSymbol}
            min={0}
            max={5}
            step={1}
          />

          <NumberField
            id="max-calls"
            name={K.maxCallsPerRun}
            label="เพดานการเรียก AI ต่อรอบ"
            defaultValue={initial.maxCallsPerRun}
            min={0}
            max={10000}
            step={1}
            hint="กันโควตา free tier หมดกลางวัน"
          />
        </div>
      </Panel>

      <Panel
        title="แหล่งข้อมูล"
        description="API key ของราคา ข่าว งบ SEC และ secret สำหรับเรียกงานรายวัน"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SecretField
            id="finnhub-key"
            name={K.finnhubApiKey}
            label="Finnhub API key"
            configured={initial.finnhubKeySet}
            hint="ใช้ดึงราคา ข่าว และปฏิทินงบของตลาดสหรัฐ"
          />

          <SecretField
            id="tiingo-key"
            name={K.tiingoApiKey}
            label="Tiingo API key"
            configured={initial.tiingoKeySet}
            hint="ใช้ดึงราคารายวันย้อนหลังสำหรับ MA/RSI/ATR"
          />

          <Field
            label="SEC EDGAR User-Agent"
            htmlFor="sec-user-agent"
            hint='SEC กำหนดให้ระบุชื่อและอีเมลที่ติดต่อได้ เช่น "Your Name you@email.com"'
          >
            <Input
              id="sec-user-agent"
              name={K.secUserAgent}
              defaultValue={initial.secUserAgent}
              placeholder="Your Name you@email.com"
            />
          </Field>

          <SecretField
            id="cron-secret"
            name={K.cronSecret}
            label="Cron secret"
            configured={initial.cronSecretSet}
            hint="ใช้ป้องกัน endpoint /api/cron/daily"
          />

          <label
            htmlFor="demo-mode"
            className="flex items-start gap-3 rounded-xl border border-border bg-background px-4 py-3 sm:col-span-2"
          >
            <input
              id="demo-mode"
              name={K.dataMode}
              type="checkbox"
              defaultChecked={initial.demoData}
              className="mt-1 size-4 rounded border-input accent-foreground"
            />
            <span className="min-w-0">
              <span className="title-4 block">ใช้ข้อมูลตัวอย่าง</span>
              <span className="caption-5 mt-1 block text-muted-foreground">
                เปิดเพื่อลองหน้าจอด้วยข้อมูล seed อย่าใช้ตัดสินใจลงทุนจริง
              </span>
            </span>
          </label>
        </div>
      </Panel>

      <Panel
        title="น้ำหนักคะแนน"
        description="น้ำหนักของสี่ชั้นวิเคราะห์ ระบบจะ normalize ให้รวมเป็น 100% อัตโนมัติ"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            id="weight-fundamentals"
            name={K.weightFundamentals}
            label="พื้นฐาน"
            defaultValue={initial.weights.fundamentals}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            id="weight-valuation"
            name={K.weightValuation}
            label="มูลค่า"
            defaultValue={initial.weights.valuation}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            id="weight-news"
            name={K.weightNews}
            label="ข่าวและแผน"
            defaultValue={initial.weights.news}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            id="weight-technical"
            name={K.weightTechnical}
            label="จังหวะราคา"
            defaultValue={initial.weights.technical}
            min={0}
            max={100}
            suffix="%"
          />
        </div>

        <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
          <NumberField
            id="threshold-buy"
            name={K.thresholdBuy}
            label="ซื้อเมื่อคะแนน ≥"
            defaultValue={initial.thresholds.buy}
            min={0}
            max={100}
            step={1}
          />
          <NumberField
            id="threshold-hold"
            name={K.thresholdHold}
            label="ถือเมื่อคะแนน ≥"
            defaultValue={initial.thresholds.hold}
            min={0}
            max={100}
            step={1}
          />
          <NumberField
            id="threshold-trim"
            name={K.thresholdTrim}
            label="ลดเมื่อคะแนน ≥"
            defaultValue={initial.thresholds.trim}
            min={0}
            max={100}
            step={1}
            hint="ต้องเรียง ซื้อ > ถือ > ลด"
          />
        </div>
      </Panel>

      <Panel
        title="เพดานความเสี่ยง"
        description="ใช้เตือนในหน้าภาพรวม ความเสี่ยง พอร์ต และการหักคะแนนสัญญาณ ETF"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            id="max-position-weight"
            name={K.maxPositionWeight}
            label="หุ้นตัวเดียว"
            defaultValue={initial.risk.maxPositionWeight}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            id="max-sector-weight"
            name={K.maxSectorWeight}
            label="กลุ่มธุรกิจเดียว"
            defaultValue={initial.risk.maxSectorWeight}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            id="etf-cap"
            name={K.etfCap}
            label="ETF ตลาดกว้าง"
            defaultValue={initial.risk.etfCap}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            id="etf-sector-cap"
            name={K.etfSectorCap}
            label="ETF เฉพาะกลุ่ม"
            defaultValue={initial.risk.etfSectorCap}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            id="atr-stop"
            name={K.atrStopMultiple}
            label="จุดยอมแพ้"
            defaultValue={initial.atrStopMultiple}
            min={0.1}
            max={20}
            suffix="× ATR"
            hint="ใช้คำนวณจุด stop ของสัญญาณใหม่"
          />
          <NumberField
            id="atr-target"
            name={K.atrTargetMultiple}
            label="เป้าหมาย"
            defaultValue={initial.atrTargetMultiple}
            min={0.1}
            max={20}
            suffix="× ATR"
          />
        </div>
      </Panel>

      <div className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-2xl border border-border bg-card/95 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p
          role={state.error ? "alert" : undefined}
          className={cn(
            "caption-2 pretty",
            state.error ? "text-negative" : "text-muted-foreground",
          )}
        >
          {state.error ??
            "ค่าที่บันทึกจะถูกเก็บใน SQLite และใช้ทันทีหลังรีเฟรช"}
        </p>
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? "กำลังบันทึก" : "บันทึกการตั้งค่า"}
        </Button>
      </div>
    </form>
  );
}
