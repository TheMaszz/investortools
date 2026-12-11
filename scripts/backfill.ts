import { BENCHMARK_SYMBOL } from "../src/config/scoring";
import { closeDb } from "../src/lib/db/client";
import { listHoldings } from "../src/lib/db/repositories/holdings";
import { backfillPrices, summarizeBackfill } from "../src/lib/jobs/backfill-prices";
import { getPriceProvider } from "../src/lib/providers/prices";
import { getPriceHealth } from "../src/lib/portfolio/price-data";

function readArg(name: string) {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

async function main() {
  const years = Number(readArg("years") ?? 2);
  const forceFull = process.argv.includes("--full");
  const explicit = readArg("symbols");
  const symbols = explicit
    ? explicit.split(",").map((symbol) => symbol.trim()).filter(Boolean)
    : [...new Set([...listHoldings().map((holding) => holding.symbol), BENCHMARK_SYMBOL])];

  if (symbols.length === 0) {
    console.log("ไม่มี symbol ให้ดึง (พอร์ตว่าง) ใช้ --symbols=AAPL,MSFT เพื่อระบุเอง");
    closeDb();
    return;
  }

  const provider = getPriceProvider();
  console.log(`แหล่งราคา: ${provider.label} · ${symbols.length} symbol · ย้อนหลัง ${years} ปี${forceFull ? " · refetch เต็มชุด" : ""}`);

  const report = await backfillPrices(symbols, years, {
    forceFull,
    onResult: (result) => {
      console.log(
        `${result.symbol.padEnd(8)} ${result.status.padEnd(13)} ${(result.mode ?? "-").padEnd(24)} ` +
          `รับ ${String(result.fetched).padStart(4)} · เพิ่ม ${String(result.added).padStart(4)} · รวม ${String(result.totalBars).padStart(4)}` +
          (result.rejected ? ` · ตัดทิ้ง ${result.rejected}` : "") +
          (result.message ? ` · ${result.message}` : ""),
      );
    },
  });

  const summary = summarizeBackfill(report);
  console.log(`\n${summary.status === "ok" ? "สำเร็จ" : "ไม่สมบูรณ์"}: ${summary.detail}`);

  console.log("\nสุขภาพข้อมูล");
  for (const health of getPriceHealth(symbols)) {
    console.log(
      `${health.symbol.padEnd(8)} ${health.status.padEnd(12)} แท่ง ${String(health.barCount).padStart(4)} · ล่าสุด ${health.lastDate ?? "-"}`,
    );
    for (const issue of health.issues) console.log(`           - ${issue.message}`);
  }

  closeDb();
  if (summary.status === "failed") process.exitCode = 1;
}

void main();
