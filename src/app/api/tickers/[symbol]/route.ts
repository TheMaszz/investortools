import { latestSignalForSymbol } from "@/lib/db/repositories/signals";
import { newsForSymbol } from "@/lib/db/repositories/news";
import { getPosition } from "@/lib/portfolio/service";
import { weightedScore } from "@/lib/scoring/score";
import type { SignalScores } from "@/lib/domain/types";

/** สัญญาณเก่าที่ไม่มี data.total: คิดจากคะแนนทั้งสี่ชั้น (ถ้าชั้นไหนไม่มีคะแนนก็ไม่คิดรวม) */
function legacyTotal(scores: SignalScores): number | null {
  const { fundamentals, valuation, news, technical } = scores;
  if (fundamentals == null || valuation == null || news == null || technical == null) return null;
  return weightedScore({ fundamentals, valuation, news, technical });
}

interface RouteParams {
  params: Promise<{ symbol: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { symbol: rawSymbol } = await params;
  const symbol = decodeURIComponent(rawSymbol).toUpperCase();

  const position = getPosition(symbol);
  const signal = position?.signal ?? latestSignalForSymbol(symbol);

  if (!position && !signal) {
    return Response.json({ error: "ไม่พบข้อมูลหุ้นตัวนี้" }, { status: 404 });
  }

  return Response.json({
    symbol,
    position,
    signal,
    totalScore: signal ? (signal.data?.total ?? legacyTotal(signal.scores)) : null,
    news: newsForSymbol(symbol, 10),
  });
}
