import { NextRequest, NextResponse } from "next/server";
import { getFullAdminSession } from "../../../../../../../../lib/admin-auth";
import { listTechnicianCalendars } from "../../../../../../../../lib/google-calendar";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await getFullAdminSession()) return NextResponse.json({ error: "K této akci nemáte oprávnění." }, { status: 403 });

  const { id } = await params;
  try {
    const calendars = await listTechnicianCalendars(id);
    return NextResponse.json({ data: calendars });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Neznámá chyba.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
