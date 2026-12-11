"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, MinusCircle, Play, XCircle } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runDailyJobAction } from "@/app/(app)/settings/actions";
import type { JobReport, JobStepStatus } from "@/lib/jobs/daily";
import { cn } from "@/lib/utils";

const STEP_LABEL: Record<string, string> = {
  portfolio: "พอร์ต",
  quotes: "ราคา",
  news: "ข่าว",
  digest: "สรุปข่าวภาษาไทย",
  brief: "สรุปเช้า",
};

const STEP_ICON: Record<JobStepStatus, typeof CheckCircle> = {
  ok: CheckCircle,
  skipped: MinusCircle,
  failed: XCircle,
};

const STEP_TONE: Record<JobStepStatus, string> = {
  ok: "text-positive",
  skipped: "text-muted-foreground",
  failed: "text-negative",
};

export function RunJobButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [report, setReport] = useState<JobReport | null>(null);

  function run() {
    startTransition(async () => {
      const result = await runDailyJobAction();
      if (result.ok && result.report) {
        setReport(result.report);
        if (result.report.status === "partial") {
          toast.warning("งานรายวันเสร็จบางส่วน ดูรายละเอียดด้านล่าง");
        } else {
          toast.success("รันงานรายวันเสร็จแล้ว");
        }
        router.refresh();
      } else {
        toast.error(result.error ?? "งานรายวันล้มเหลว ลองอีกครั้ง");
      }
    });
  }

  return (
    <div>
      <Button onClick={run} disabled={pending}>
        <Play size={14} weight="fill" aria-hidden />
        {pending ? "กำลังรันงาน อาจใช้เวลาหลายวินาที" : "รันงานรายวันตอนนี้"}
      </Button>

      {report ? (
        <ul className="mt-4 flex flex-col gap-2" aria-live="polite">
          {report.steps.map((step) => {
            const Icon = STEP_ICON[step.status];
            return (
              <li key={step.name} className="flex items-start gap-3">
                <Icon
                  size={16}
                  weight="fill"
                  className={cn("mt-0.5 shrink-0", STEP_TONE[step.status])}
                  aria-hidden
                />
                <div className="min-w-0">
                  <p className="body-5">{STEP_LABEL[step.name] ?? step.name}</p>
                  <p className="caption-5 text-muted-foreground">{step.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
