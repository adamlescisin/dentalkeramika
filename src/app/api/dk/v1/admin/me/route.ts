import { NextResponse } from "next/server";
import { getAdminSession } from "../../../../../../lib/admin-auth";

export const dynamic = "force-dynamic";

/** Which admin level the current user has — used to tailor the admin menu. */
export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "K této akci nemáte oprávnění." }, { status: 403 });
  return NextResponse.json({ role: session.adminRole });
}
