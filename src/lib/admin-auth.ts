import { getSessionFromCookies } from "./auth";
import { db } from "../../db";
import { dk_users } from "../../db/schema";
import { eq } from "drizzle-orm";

/**
 * Two admin levels, both configured by environment variable (comma-separated e-mails):
 *   ADMIN_EMAIL           – full admins (everything)
 *   ADMIN_LIMITED_EMAILS  – restricted admins: everything except reservation
 *                           migration, technicians and Google Calendar
 */
export type AdminRole = "full" | "limited";

function emailList(v: string | undefined): string[] {
  return (v ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

async function resolveAdmin() {
  const full = emailList(process.env.ADMIN_EMAIL);
  const limited = emailList(process.env.ADMIN_LIMITED_EMAILS);
  if (full.length === 0 && limited.length === 0) return null;

  const session = await getSessionFromCookies();
  if (!session) return null;

  const [user] = await db
    .select({ email: dk_users.email })
    .from(dk_users)
    .where(eq(dk_users.id, session.userId))
    .limit(1);
  if (!user) return null;

  const email = user.email.toLowerCase();
  const adminRole: AdminRole | null = full.includes(email) ? "full" : limited.includes(email) ? "limited" : null;
  if (!adminRole) return null;
  return { ...session, adminRole };
}

/** Any admin (full or limited). */
export async function getAdminSession() {
  return resolveAdmin();
}

/** Full admins only — for migration, technicians and Google Calendar. */
export async function getFullAdminSession() {
  const s = await resolveAdmin();
  return s?.adminRole === "full" ? s : null;
}
