import { connection } from "next/server";
import { listHoldingSymbols } from "@/lib/db/repositories/holdings";
import { CommandPaletteDialog } from "./command-palette";

export async function PaletteLoader() {
  await connection();
  return <CommandPaletteDialog symbols={listHoldingSymbols()} />;
}
