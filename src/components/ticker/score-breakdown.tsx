import { LAYER_WEIGHT_FACTOR, type ScoringConfig } from "@/config/scoring";
import { layerWeightsFor, normalizeWeights, weightedScore } from "@/lib/scoring/score";
import { formatWeight } from "@/lib/format";
import type { LayerKey, SignalData, SignalScores } from "@/lib/domain/types";

const LAYERS: { key: LayerKey; label: string; hint: string }[] = [
  { key: "fundamentals", label: "พื้นฐาน", hint: "รายได้ กำไร margin หนี้" },
  { key: "valuation", label: "มูลค่า", hint: "P/E และ PEG จากงบล่าสุด" },
  { key: "news", label: "ข่าวและแผน", hint: "guidance ดีลใหม่ ฟ้องร้อง" },
  { key: "technical", label: "จังหวะราคา", hint: "MA RSI และแนวรับ" },
];



/**
 * Shows how the total is built: each layer score times its weight, then where
 * the total lands against the decision thresholds.
 * ชั้นที่ไม่มีข้อมูลแสดงว่า "ไม่มีข้อมูล" และไม่นับในคะแนนรวม ชั้นที่ข้อมูลไม่ครบถูกลดน้ำหนัก
 * ชั้นที่ไม่ใช้กับสินทรัพย์ (ETF ไม่มีงบ) แสดงว่า "ข้าม" ส่วน ETF มีแถวตัวกันสัดส่วนพอร์ตที่หักคะแนนรวมเมื่อเกินเพดาน
 */
export function ScoreBreakdown({
  scores,
  data,
  scoring,
}: {
  scores: SignalScores;
  data?: SignalData | null;
  scoring: ScoringConfig;
}) {
  const zones = [
    { label: "ขาย", from: 0, to: scoring.thresholds.trim, color: "var(--negative)" },
    { label: "ลด", from: scoring.thresholds.trim, to: scoring.thresholds.hold, color: "var(--caution)" },
    { label: "ถือ", from: scoring.thresholds.hold, to: scoring.thresholds.buy, color: "var(--muted-foreground)" },
    { label: "ซื้อ", from: scoring.thresholds.buy, to: 100, color: "var(--positive)" },
  ];
  const total = data
    ? data.total
    : weightedScore(
        {
          fundamentals: scores.fundamentals ?? 0,
          valuation: scores.valuation ?? 0,
          news: scores.news ?? 0,
          technical: scores.technical ?? 0,
        },
        scoring.weights,
      );
  const base = normalizeWeights(layerWeightsFor(data?.assetType ?? "stock", scoring));
  const stateOf = (key: LayerKey) => data?.layers[key];
  const scoreOf = (key: LayerKey): number | null => {
    const state = stateOf(key);
    return state?.score !== undefined ? state.score : scores[key];
  };
  const effective = (key: LayerKey) => {
    const state = stateOf(key);
    return state ? base[key] * LAYER_WEIGHT_FACTOR[state.status] : base[key];
  };
  const coverage = data ? data.coverage : 1;
  const guard = data?.portfolioGuard ?? null;

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="caption-4 text-muted-foreground">คะแนนรวม</p>
          <p className="num heading-4 mt-1">
            {total}
            <span className="body-6 ml-1 text-muted-foreground">/ 100</span>
          </p>
          {data ? (
            <p className="caption-5 mt-1 text-muted-foreground">
              ใช้ข้อมูล <span className="num">{Math.round(coverage * 100)}%</span> ของน้ำหนักทั้งหมด
            </p>
          ) : null}
        </div>
        <p className="caption-5 pretty max-w-48 text-right text-muted-foreground">
          ตัดสินจากเกณฑ์ ซื้อ ≥ {scoring.thresholds.buy} · ถือ ≥ {scoring.thresholds.hold} · ลด ≥{" "}
          {scoring.thresholds.trim}
        </p>
      </div>

      <div className="relative mt-6">
        <div
          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full"
          role="img"
          aria-label={`คะแนนรวม ${total} จาก 100`}
        >
          {zones.map((zone) => (
            <span
              key={zone.label}
              className="h-full"
              style={{
                width: `${zone.to - zone.from}%`,
                backgroundColor: zone.color,
                opacity: total >= zone.from && total < (zone.to === 100 ? 101 : zone.to) ? 1 : 0.28,
              }}
            />
          ))}
        </div>
        <span
          className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${total}%` }}
          aria-hidden
        />
        <div className="relative mt-2 h-4">
          {zones.map((zone) => (
            <span
              key={zone.label}
              className="caption-5 absolute -translate-x-1/2 text-muted-foreground"
              style={{ left: `${(zone.from + zone.to) / 2}%` }}
            >
              {zone.label}
            </span>
          ))}
        </div>
      </div>

      <ul className="mt-6 flex flex-col gap-4">
        {LAYERS.map((layer) => {
          const state = stateOf(layer.key);
          const status = state?.status ?? "ok";
          const missing = state?.missing ?? [];
          const score = scoreOf(layer.key);
          const weight = effective(layer.key);

          if (status === "skipped") {
            return (
              <li key={layer.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="body-5 text-muted-foreground">{layer.label}</span>
                  <span className="caption-4 text-muted-foreground">ข้าม · ไม่นับในคะแนน</span>
                </div>
                <p className="caption-5 pretty mt-1 text-muted-foreground">{missing.join(" · ")}</p>
              </li>
            );
          }

          if (status === "none" || score == null) {
            return (
              <li key={layer.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="body-5">{layer.label}</span>
                  <span className="caption-4 text-caution">ไม่มีข้อมูล · ไม่นับในคะแนน</span>
                </div>
                <p className="caption-5 pretty mt-1 text-muted-foreground">{missing.join(" · ")}</p>
              </li>
            );
          }

          return (
            <li key={layer.key}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  <span className="body-5">{layer.label}</span>
                  <span className="caption-5 text-muted-foreground">
                    น้ำหนัก {formatWeight(coverage > 0 ? weight / coverage : weight)}
                  </span>
                  {status === "partial" ? (
                    <span className="caption-5 text-caution">ข้อมูลไม่ครบ ลดน้ำหนักครึ่งหนึ่ง</span>
                  ) : null}
                </div>
                <div className="num flex items-baseline gap-3">
                  <span className="caption-5 text-muted-foreground">
                    +{((score * weight) / (coverage > 0 ? coverage : 1)).toFixed(1)}
                  </span>
                  <span className="body-4 w-8 text-right">{Math.round(score)}</span>
                </div>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-raised">
                <div
                  className="grow-x h-full rounded-full bg-foreground"
                  style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                />
              </div>
              <p className="caption-5 pretty mt-1 text-muted-foreground">
                {status === "partial" && missing.length > 0 ? `ขาด: ${missing.join(" · ")}` : layer.hint}
              </p>
            </li>
          );
        })}

        {guard ? (
          <li className="border-t border-border pt-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="body-5">สัดส่วนพอร์ต</span>
              {guard.weight == null ? (
                <span className="caption-4 text-caution">ไม่มีข้อมูล · ไม่หักคะแนน</span>
              ) : guard.penalty > 0 ? (
                <span className="num caption-4 text-caution">หัก {guard.penalty.toFixed(1)} คะแนน</span>
              ) : (
                <span className="caption-4 text-muted-foreground">ไม่หักคะแนน</span>
              )}
            </div>
            <p className="caption-5 pretty mt-1 text-muted-foreground">
              {guard.weight == null
                ? "ไม่ได้ถือ symbol นี้อยู่ จึงไม่มีสัดส่วนให้เทียบเพดาน"
                : `${formatWeight(guard.weight)} ของพอร์ต เทียบเพดาน ${formatWeight(guard.cap)} · ใต้เพดานไม่หัก เกินเพดานหักจากคะแนนรวมเท่านั้น ไม่เคยเพิ่มคะแนน`}
            </p>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
