"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  ArrowsClockwise,
  ChartLine,
  CheckCircle,
  CircleNotch,
  Database,
  Desktop,
  FileText,
  Key,
  Lightning,
  MinusCircle,
  Sparkle,
  Warning,
} from "@phosphor-icons/react";
import { Panel } from "@/components/common/panel";
import { Button } from "@/components/ui/button";
import { checkConnectionsAction } from "@/app/(app)/settings/actions";
import type {
  ConnectionCheck,
  ConnectionGroup,
  ConnectionReport,
  ConnectionStatus,
} from "@/lib/settings/connection-types";
import { cn } from "@/lib/utils";

const GROUP_LABEL: Record<ConnectionGroup, string> = {
  ai: "AI",
  data: "แหล่งข้อมูล",
  system: "ระบบ",
};

const GROUP_ORDER: ConnectionGroup[] = ["ai", "data", "system"];

const SERVICE_ICON: Record<string, typeof Database> = {
  gemini: Sparkle,
  groq: Lightning,
  ollama: Desktop,
  finnhub: ChartLine,
  tiingo: ChartLine,
  sec: FileText,
  database: Database,
  cron: Key,
};

const STATUS_META: Record<
  ConnectionStatus,
  { icon: typeof CheckCircle; tone: string; label: string }
> = {
  ok: { icon: CheckCircle, tone: "text-positive", label: "เชื่อมต่อแล้ว" },
  missing: { icon: MinusCircle, tone: "text-muted-foreground", label: "ยังไม่ได้ตั้งค่า" },
  error: { icon: Warning, tone: "text-negative", label: "เชื่อมต่อไม่สำเร็จ" },
};

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function ConnectionRow({ check }: { check: ConnectionCheck }) {
  const ServiceIcon = SERVICE_ICON[check.id] ?? Database;
  const meta = STATUS_META[check.status];
  const StatusIcon = meta.icon;

  return (
    <li className="flex items-start gap-3 rounded-xl border border-border bg-background px-4 py-3">
      <ServiceIcon
        size={20}
        weight="duotone"
        className="mt-0.5 shrink-0 text-muted-foreground"
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="body-5 truncate">{check.label}</p>
          <StatusIcon
            size={15}
            weight="fill"
            className={cn("shrink-0", meta.tone)}
            aria-hidden
          />
          <span className="sr-only">{meta.label}</span>
        </div>
        <p className="caption-5 pretty mt-1 text-muted-foreground">{check.detail}</p>
      </div>
      {check.latencyMs != null && check.status !== "missing" ? (
        <span className="num caption-5 shrink-0 text-muted-foreground">{check.latencyMs} ms</span>
      ) : null}
    </li>
  );
}

export function ConnectionStatus() {
  const [report, setReport] = useState<ConnectionReport | null>(null);
  const [failedToRun, setFailedToRun] = useState(false);
  const [pending, startTransition] = useTransition();
  const requested = useRef(false);

  const run = useCallback(() => {
    startTransition(async () => {
      try {
        const result = await checkConnectionsAction();
        setReport(result);
        setFailedToRun(false);
      } catch {
        setFailedToRun(true);
      }
    });
  }, []);

  // ตรวจอัตโนมัติครั้งแรกตอนเปิดหน้า (กัน StrictMode เรียกซ้ำ)
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    run();
  }, [run]);

  const results = report?.results ?? [];
  const okCount = results.filter((check) => check.status === "ok").length;

  return (
    <Panel
      title="สถานะการเชื่อมต่อ"
      description="ตรวจ API key และบริการที่ตั้งไว้จริง ค่าคีย์ไม่ถูกส่งออกจากเซิร์ฟเวอร์"
      action={
        <Button variant="outline" size="sm" onClick={run} disabled={pending}>
          {pending ? (
            <CircleNotch size={14} className="animate-spin" aria-hidden />
          ) : (
            <ArrowsClockwise size={14} aria-hidden />
          )}
          {pending ? "กำลังตรวจสอบ" : "ตรวจสอบอีกครั้ง"}
        </Button>
      }
    >
      <div aria-live="polite" className="flex flex-col gap-5">
        {report ? (
          <p className="caption-2 pretty text-muted-foreground">
            พร้อมใช้งาน {okCount}/{results.length} บริการ · ตรวจล่าสุด {timeLabel(report.checkedAt)}
          </p>
        ) : null}

        {!report && pending ? (
          <div
            className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            aria-label="กำลังตรวจสอบการเชื่อมต่อ"
          >
            {Array.from({ length: 8 }).map((_, index) => (
              <div
                key={index}
                className="h-[74px] animate-pulse rounded-xl border border-border bg-surface"
              />
            ))}
          </div>
        ) : null}

        {failedToRun ? (
          <p role="alert" className="body-5 text-negative">
            ตรวจสอบการเชื่อมต่อไม่สำเร็จ ลองกดปุ่มอีกครั้ง
          </p>
        ) : null}

        {report ? (
          <div className={cn("flex flex-col gap-5", pending && "opacity-60")}>
            {GROUP_ORDER.map((group) => {
              const groupResults = results.filter((check) => check.group === group);
              if (groupResults.length === 0) return null;
              return (
                <section key={group} className="flex flex-col gap-2">
                  <h3 className="caption-4 text-muted-foreground">{GROUP_LABEL[group]}</h3>
                  <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {groupResults.map((check) => (
                      <ConnectionRow key={check.id} check={check} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
