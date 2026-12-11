import { createHolding, listHoldings } from "@/lib/db/repositories/holdings";
import { holdingInputSchema } from "@/lib/validation/holding";
import { getPortfolioSummary } from "@/lib/portfolio/service";

export async function GET() {
  const holdings = listHoldings();
  return Response.json({
    holdings,
    summary: holdings.length > 0 ? getPortfolioSummary() : null,
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "รูปแบบ JSON ไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = holdingInputSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "ข้อมูลไม่ถูกต้อง",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 422 },
    );
  }

  try {
    const holding = createHolding(parsed.data);
    return Response.json({ holding }, { status: 201 });
  } catch {
    return Response.json({ error: "บันทึกไม่สำเร็จ" }, { status: 500 });
  }
}
