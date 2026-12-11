import { getHolding, removeHolding } from "@/lib/db/repositories/holdings";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const holding = getHolding(Number(id));

  if (!holding) {
    return Response.json({ error: "ไม่พบรายการ" }, { status: 404 });
  }
  return Response.json({ holding });
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const numericId = Number(id);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    return Response.json({ error: "id ไม่ถูกต้อง" }, { status: 400 });
  }

  const removed = removeHolding(numericId);
  if (!removed) {
    return Response.json({ error: "ไม่พบรายการ" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
