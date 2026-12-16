import { NextRequest, NextResponse } from "next/server";
import { db } from "../../../../../../../../db";
import { dk_reservations, dk_reservation_events } from "../../../../../../../../db/schema";
import { eq } from "drizzle-orm";
import { getAdminSession } from "../../../../../../../lib/admin-auth";
import { deleteCalendarEvent } from "../../../../../../../lib/google-calendar";
import { notifyReservationChange } from "../../../../../../../lib/reservation-notify";

export const dynamic = "force-dynamic";

const MAX_BATCH = 200;
// Pending reservations are "declined" (rejected); live ones are "cancelled".
const CANCELLABLE = new Set(["pending", "confirmed", "rescheduled"]);

/**
 * Admin cancel/decline of one or more reservations.
 * Body: { ids: string[], reason?: string }
 *
 * Setting the status to cancelled/rejected removes the row from the
 * btree_gist overlap constraint, so the slot is immediately bookable again;
 * the Google Calendar event (schedule ground truth) is deleted too.
 */
export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "K této akci nemáte oprávnění." }, { status: 403 });

  let ids: string[];
  let reason: string | undefined;
  try {
    const body = await req.json();
    ids = Array.isArray(body.ids) ? body.ids.filter((v: unknown): v is string => typeof v === "string") : [];
    reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : undefined;
  } catch {
    return NextResponse.json({ error: "Neplatný požadavek." }, { status: 400 });
  }

  ids = Array.from(new Set(ids));
  if (ids.length === 0) {
    return NextResponse.json({ error: "Nebyly vybrány žádné rezervace." }, { status: 400 });
  }
  if (ids.length > MAX_BATCH) {
    return NextResponse.json({ error: `Najednou lze zrušit nejvýše ${MAX_BATCH} rezervací.` }, { status: 400 });
  }

  let cancelled = 0;
  let skipped = 0;
  let failed = 0;

  // Sequential: neon-http has no transactions here and batches are small.
  for (const id of ids) {
    try {
      const [row] = await db.select().from(dk_reservations).where(eq(dk_reservations.id, id)).limit(1);
      if (!row) { skipped++; continue; }
      if (!CANCELLABLE.has(row.status)) { skipped++; continue; }

      const newStatus = row.status === "pending" ? "rejected" : "cancelled";

      await db
        .update(dk_reservations)
        .set({ status: newStatus, cancel_reason: reason ?? null, cancelled_at: new Date(), updated_at: new Date() })
        .where(eq(dk_reservations.id, id));

      await db.insert(dk_reservation_events).values({
        reservation_id: id,
        actor: `admin:${session.userId}`,
        type: newStatus === "rejected" ? "rejected" : "cancelled",
        to_json: reason ? JSON.stringify({ reason }) : null,
      });

      // Free the Google Calendar slot (best-effort; webhook has a grace window).
      if (row.google_event_id && row.google_calendar_id && row.technician_id) {
        deleteCalendarEvent(row.google_calendar_id, row.google_event_id, row.technician_id).catch(console.error);
      }

      await notifyReservationChange({
        reservation: { ...row, status: newStatus },
        kind: newStatus === "rejected" ? "rejected" : "cancelled",
        reason: reason ?? null,
        changedBy: "administrátor DentálníKeramika",
      });

      cancelled++;
    } catch (err) {
      console.error("[admin cancel] failed for reservation", id, err instanceof Error ? err.message : err);
      failed++;
    }
  }

  return NextResponse.json({ ok: true, cancelled, skipped, failed });
}
