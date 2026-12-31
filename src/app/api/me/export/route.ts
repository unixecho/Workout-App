import { NextResponse } from "next/server";
import { exportData } from "@/lib/server/export";
import { ActionError } from "@/lib/server/guard";

/** The person's own data as one file. */
export async function GET() {
  try {
    return new NextResponse(JSON.stringify(await exportData(), null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="repup-data.json"', "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof ActionError ? error.code : "failed";
    return NextResponse.json({ error: code }, { status: code === "signed_out" ? 401 : code === "slow_down" ? 429 : 500 });
  }
}
