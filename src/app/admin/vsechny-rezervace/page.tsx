import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminSession } from "../../../lib/admin-auth";
import { AdminShell } from "../_components/AdminShell";
import { db } from "../../../../db";
import {
  dk_accounts,
  dk_reservations,
  dk_services,
  dk_locations,
  dk_technicians,
} from "../../../../db/schema";
import { and, asc, desc, eq, gte, lt, ne, type SQL } from "drizzle-orm";
import { HeatLegend, MONTHS_CS, WEEKDAYS_CS, heatStyle, pragueDate, shiftDay, weekdayIndex } from "../_components/calendar";

export const dynamic = "force-dynamic";
export const metadata = { title: "Všechny rezervace" };

const LIMIT = 500;

const STATUS_LABELS: Record<string, string> = {
  pending: "Čeká na potvrzení",
  confirmed: "Potvrzeno",
  rescheduled: "Přeloženo",
  cancelled: "Zrušeno",
  completed: "Dokončeno",
  no_show: "Nedostavil se",
  rejected: "Odmítnuto",
};
const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  pending: { bg: "#fffbea", color: "#7a5200" },
  confirmed: { bg: "#f0faf5", color: "#1a6b3c" },
  rescheduled: { bg: "#e8f6fa", color: "#046B87" },
  cancelled: { bg: "#fff5f5", color: "#7a1a1a" },
  completed: { bg: "#f0f4ff", color: "#1a3a7a" },
  no_show: { bg: "#fff5f5", color: "#7a1a1a" },
  rejected: { bg: "#fff5f5", color: "#7a1a1a" },
};
type ReservationStatus = typeof dk_reservations.$inferSelect.status;

/** UTC instant of 00:00 Europe/Prague on a YYYY-MM-DD date. */
function pragueMidnight(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcMidnight = new Date(Date.UTC(y, m - 1, d));
  if (isNaN(utcMidnight.getTime())) return null;
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Prague", hour: "2-digit", hour12: false }).format(utcMidnight)
  ) % 24;
  return new Date(utcMidnight.getTime() - hour * 3600_000);
}

function fmtDay(d: Date) {
  return d.toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague", weekday: "short", day: "numeric", month: "numeric", year: "numeric" });
}
function fmtTime(d: Date) {
  return d.toLocaleTimeString("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });
}

export default async function VsechnyRezervacePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/prihlasit");

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const practice = one("ordinace");
  const status = one("stav") || "active";
  const calendar = one("zobrazeni") === "kalendar";
  const today = pragueDate(new Date());
  const month = /^\d{4}-\d{2}$/.test(one("mesic")) ? one("mesic") : today.slice(0, 7);
  const monthStart = `${month}-01`;
  const nextMonthStart = (() => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  })();
  const prevMonth = (() => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  })();
  const selectedDay = /^\d{4}-\d{2}-\d{2}$/.test(one("den")) && one("den").startsWith(month)
    ? one("den")
    : today.startsWith(month) ? today : "";
  // In calendar mode the visible month replaces the od/do filter.
  const from = calendar ? monthStart : one("od");
  const to = calendar ? shiftDay(nextMonthStart, -1) : one("do");

  const conditions: SQL[] = [];
  if (practice) conditions.push(eq(dk_reservations.account_id, practice));
  if (status === "active") conditions.push(ne(dk_reservations.status, "cancelled"));
  else if (status !== "all" && status in STATUS_LABELS) conditions.push(eq(dk_reservations.status, status as ReservationStatus));
  const fromDt = from ? pragueMidnight(from) : null;
  const toDt = to ? pragueMidnight(to) : null;
  if (fromDt) conditions.push(gte(dk_reservations.starts_at, fromDt));
  if (toDt) {
    const next = new Date(Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10) + 1)).toISOString().slice(0, 10);
    const endDt = pragueMidnight(next);
    if (endDt) conditions.push(lt(dk_reservations.starts_at, endDt));
  }

  const [accounts, rows] = await Promise.all([
    db.select({ id: dk_accounts.id, name: dk_accounts.name }).from(dk_accounts).orderBy(asc(dk_accounts.name)),
    db
      .select({
        id: dk_reservations.id,
        account_id: dk_reservations.account_id,
        starts_at: dk_reservations.starts_at,
        ends_at: dk_reservations.ends_at,
        status: dk_reservations.status,
        requester_name: dk_reservations.requester_name,
        requester_phone: dk_reservations.requester_phone,
        patient_name: dk_reservations.patient_name,
        note: dk_reservations.note,
        cancel_reason: dk_reservations.cancel_reason,
        reschedule_count: dk_reservations.reschedule_count,
        created_at: dk_reservations.created_at,
        account_name: dk_accounts.name,
        service_name: dk_services.name,
        location_label: dk_locations.label,
        location_street: dk_locations.street,
        location_city: dk_locations.city,
        location_zip: dk_locations.zip,
        technician_name: dk_technicians.display_name,
      })
      .from(dk_reservations)
      .innerJoin(dk_accounts, eq(dk_accounts.id, dk_reservations.account_id))
      .innerJoin(dk_services, eq(dk_services.id, dk_reservations.service_id))
      .innerJoin(dk_locations, eq(dk_locations.id, dk_reservations.location_id))
      .leftJoin(dk_technicians, eq(dk_technicians.id, dk_reservations.technician_id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(fromDt ? asc(dk_reservations.starts_at) : desc(dk_reservations.starts_at))
      .limit(calendar ? 5000 : LIMIT + 1),
  ]);

  const truncated = !calendar && rows.length > LIMIT;
  const list = truncated ? rows.slice(0, LIMIT) : rows;
  const hasFilters = !!(practice || (!calendar && (from || to)) || status !== "active");

  // Calendar mode: group the month's reservations by Prague day.
  const byDay = new Map<string, typeof rows>();
  if (calendar) for (const r of rows) {
    const d = pragueDate(r.starts_at);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d)!.push(r);
  }
  const countable = (rs: typeof rows) => rs.filter((r) => r.status !== "cancelled" && r.status !== "rejected").length;
  const monthMax = Math.max(0, ...[...byDay.values()].map(countable));
  const monthDays: (string | null)[] = [];
  if (calendar) {
    for (let i = 0; i < weekdayIndex(monthStart); i++) monthDays.push(null);
    for (let d = monthStart; d < nextMonthStart; d = shiftDay(d, 1)) monthDays.push(d);
    while (monthDays.length % 7) monthDays.push(null);
  }
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (practice) p.set("ordinace", practice);
    if (status !== "active") p.set("stav", status);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    return `/admin/vsechny-rezervace?${p.toString()}`;
  };
  const dayList = selectedDay ? byDay.get(selectedDay) ?? [] : [];
  const [mY, mM] = month.split("-").map(Number);

  const inputCls = "border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2";
  const inputStyle = { borderColor: "var(--line)", color: "var(--ink)" };
  const labelCls = "text-xs font-medium";

  return (
    <AdminShell>
      <div className="px-4 sm:px-6 md:px-8 py-6 sm:py-10 flex flex-col gap-6">
        <div>
          <Link href="/admin" className="text-sm" style={{ color: "var(--cyan-deep)" }}>← Zpět na přehled</Link>
          <h1 className="text-2xl font-bold mt-3 mb-1" style={{ color: "var(--ink)", fontVariationSettings: "'wdth' 112" }}>
            Všechny rezervace
          </h1>
          {!calendar && <p className="text-sm" style={{ color: "#6b7f8a" }}>
            {list.length === 0 ? "Žádné rezervace neodpovídají filtru." : `Zobrazeno ${list.length}${truncated ? ` (prvních ${LIMIT} — zužte filtr)` : ""} rezervací.`}
          </p>}
          {/* View switch */}
          <div className="inline-flex mt-4 rounded-lg border bg-white p-0.5 text-sm font-medium" style={{ borderColor: "var(--line)" }}>
            {[
              { on: !calendar, label: "Seznam", href: qs({}) },
              { on: calendar, label: "Kalendář", href: qs({ zobrazeni: "kalendar", mesic: month }) },
            ].map((v) => (
              <Link key={v.label} href={v.href} aria-current={v.on ? "page" : undefined}
                className="px-4 py-1.5 rounded-md"
                style={v.on ? { background: "var(--cyan)", color: "#fff" } : { color: "#6b7f8a" }}>
                {v.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Filters */}
        <form method="GET" className="bg-white rounded-xl border p-4 flex flex-wrap items-end gap-3" style={{ borderColor: "var(--line)" }}>
          <div className="flex flex-col gap-1 min-w-[200px] flex-1 max-sm:min-w-full">
            <label htmlFor="f-ordinace" className={labelCls} style={{ color: "#6b7f8a" }}>Ordinace</label>
            <select id="f-ordinace" name="ordinace" defaultValue={practice} className={inputCls} style={inputStyle}>
              <option value="">Všechny ordinace</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1 min-w-[180px] max-sm:min-w-full">
            <label htmlFor="f-stav" className={labelCls} style={{ color: "#6b7f8a" }}>Stav</label>
            <select id="f-stav" name="stav" defaultValue={status} className={inputCls} style={inputStyle}>
              <option value="active">Vše kromě zrušených</option>
              <option value="all">Vše včetně zrušených</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {calendar && <input type="hidden" name="zobrazeni" value="kalendar" />}
          {calendar && <input type="hidden" name="mesic" value={month} />}
          {!calendar && <>
          <div className="flex flex-col gap-1">
            <label htmlFor="f-od" className={labelCls} style={{ color: "#6b7f8a" }}>Termín od</label>
            <input id="f-od" type="date" name="od" defaultValue={from} className={inputCls} style={inputStyle} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="f-do" className={labelCls} style={{ color: "#6b7f8a" }}>Termín do</label>
            <input id="f-do" type="date" name="do" defaultValue={to} className={inputCls} style={inputStyle} />
          </div>
          </>}
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: "var(--cyan)" }}>
              Filtrovat
            </button>
            {hasFilters && (
              <Link href={calendar ? `/admin/vsechny-rezervace?zobrazeni=kalendar&mesic=${month}` : "/admin/vsechny-rezervace"} className="px-4 py-2 rounded-lg text-sm border bg-white" style={{ borderColor: "var(--line)", color: "#6b7f8a" }}>
                Zrušit filtry
              </Link>
            )}
          </div>
        </form>

        {/* Calendar */}
        {calendar && (
          <div className="flex flex-col gap-4">
            <div className="bg-white rounded-xl border p-3 sm:p-4" style={{ borderColor: "var(--line)" }}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <Link href={qs({ zobrazeni: "kalendar", mesic: prevMonth })} aria-label="Předchozí měsíc"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-lg border text-lg" style={{ borderColor: "var(--line)", color: "var(--ink)" }}>‹</Link>
                <div className="text-center">
                  <p className="font-bold" style={{ color: "var(--ink)", fontVariationSettings: "'wdth' 112" }}>{MONTHS_CS[mM - 1]} {mY}</p>
                  {!today.startsWith(month) && (
                    <Link href={qs({ zobrazeni: "kalendar" })} className="text-xs" style={{ color: "var(--cyan-deep)" }}>Dnes</Link>
                  )}
                </div>
                <Link href={qs({ zobrazeni: "kalendar", mesic: nextMonthStart.slice(0, 7) })} aria-label="Další měsíc"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-lg border text-lg" style={{ borderColor: "var(--line)", color: "var(--ink)" }}>›</Link>
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1">
                {WEEKDAYS_CS.map((w) => (
                  <div key={w} className="text-center text-[11px] font-semibold uppercase" style={{ color: "#9aacb8", letterSpacing: "0.05em" }}>{w}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {monthDays.map((d, i) => {
                  if (!d) return <div key={`b${i}`} />;
                  const rs = byDay.get(d) ?? [];
                  const n = countable(rs);
                  const st = heatStyle(n, monthMax);
                  const sel = d === selectedDay;
                  return (
                    <Link key={d} href={qs({ zobrazeni: "kalendar", mesic: month, den: d })} scroll={false}
                      className="rounded-lg border flex flex-col items-stretch p-1 sm:p-1.5 min-h-[48px] sm:min-h-[92px] overflow-hidden"
                      style={{ ...st, outline: sel ? "2px solid var(--ink)" : undefined, outlineOffset: sel ? 1 : undefined }}>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs tabular-nums" style={{ fontWeight: d === today ? 800 : 500, textDecoration: d === today ? "underline" : undefined }}>
                          {Number(d.slice(8))}
                        </span>
                        {n > 0 && <span className="text-sm sm:text-xs font-bold tabular-nums">{n}</span>}
                      </div>
                      {/* Short entries — tablets/desktop only */}
                      <div className="hidden sm:flex flex-col gap-0.5 mt-1">
                        {rs.filter((r) => r.status !== "cancelled" && r.status !== "rejected").slice(0, 3).map((r) => (
                          <span key={r.id} className="text-[10px] leading-tight truncate">
                            <b className="tabular-nums">{fmtTime(r.starts_at)}</b> {r.account_name}
                          </span>
                        ))}
                        {n > 3 && <span className="text-[10px] leading-tight opacity-80">+{n - 3} další</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
              <div className="flex justify-end mt-3"><HeatLegend max={monthMax} /></div>
            </div>

            {/* Selected day */}
            {selectedDay && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
                  {fmtDay(new Date(`${selectedDay}T12:00:00Z`))} — {dayList.length === 0 ? "žádné rezervace" : `${dayList.length} ${dayList.length === 1 ? "rezervace" : dayList.length < 5 ? "rezervace" : "rezervací"}`}
                </p>
                {dayList.map((r) => {
                  const st = STATUS_COLORS[r.status] ?? { bg: "#f5f5f5", color: "#4a5a66" };
                  const inactive = r.status === "cancelled" || r.status === "rejected";
                  return (
                    <div key={r.id} className="bg-white rounded-xl border p-3 sm:p-4 flex gap-3" style={{ borderColor: "var(--line)", opacity: inactive ? 0.65 : 1 }}>
                      <div className="w-14 shrink-0 tabular-nums">
                        <p className="font-bold" style={{ color: "var(--ink)" }}>{fmtTime(r.starts_at)}</p>
                        <p className="text-xs" style={{ color: "#6b7f8a" }}>{fmtTime(r.ends_at)}</p>
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/admin/ordinace/${r.account_id}`} className="font-semibold leading-snug" style={{ color: "var(--cyan-deep)" }}>{r.account_name}</Link>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: st.bg, color: st.color }}>
                            {STATUS_LABELS[r.status] ?? r.status}
                          </span>
                        </div>
                        <p className="text-sm" style={{ color: "var(--ink)" }}>{r.service_name}{r.technician_name ? ` · ${r.technician_name}` : ""}</p>
                        <p className="text-xs" style={{ color: "#6b7f8a" }}>{r.location_street}, {r.location_city}</p>
                        <p className="text-xs" style={{ color: "#6b7f8a" }}>
                          {r.requester_name} · <a href={`tel:${r.requester_phone.replace(/\s/g, "")}`} style={{ color: "var(--cyan-deep)" }}>{r.requester_phone}</a>
                        </p>
                        {r.patient_name && <p className="text-xs" style={{ color: "#4a5f6a" }}>Pacient: {r.patient_name}</p>}
                        {r.note && <p className="text-xs break-words" style={{ color: "#4a5f6a" }}>Poznámka: {r.note}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* List */}
        {!calendar && list.length > 0 && (
          <div className="bg-white rounded-xl border overflow-x-auto" style={{ borderColor: "var(--line)" }}>
            <table className="w-full text-sm" style={{ minWidth: 960 }}>
              <thead>
                <tr className="text-left text-xs uppercase" style={{ color: "#6b7f8a", letterSpacing: "0.05em", background: "var(--porcelain)" }}>
                  <th className="px-4 py-3 font-semibold">Termín</th>
                  <th className="px-4 py-3 font-semibold">Ordinace a adresa</th>
                  <th className="px-4 py-3 font-semibold">Služba / technik</th>
                  <th className="px-4 py-3 font-semibold">Objednal</th>
                  <th className="px-4 py-3 font-semibold">Detaily</th>
                  <th className="px-4 py-3 font-semibold">Stav</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => {
                  const st = STATUS_COLORS[r.status] ?? { bg: "#f5f5f5", color: "#4a5a66" };
                  const inactive = r.status === "cancelled" || r.status === "rejected";
                  return (
                    <tr key={r.id} className="align-top border-t" style={{ borderColor: "var(--line)", opacity: inactive ? 0.65 : 1 }}>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold tabular-nums" style={{ color: "var(--ink)" }}>{fmtDay(r.starts_at)}</p>
                        <p className="text-xs tabular-nums" style={{ color: "#6b7f8a" }}>{fmtTime(r.starts_at)}–{fmtTime(r.ends_at)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/admin/ordinace/${r.account_id}`} className="font-semibold" style={{ color: "var(--cyan-deep)" }}>
                          {r.account_name}
                        </Link>
                        <p className="text-xs" style={{ color: "var(--ink)" }}>{r.location_label}</p>
                        <p className="text-xs" style={{ color: "#6b7f8a" }}>{r.location_street}, {r.location_zip} {r.location_city}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p style={{ color: "var(--ink)" }}>{r.service_name}</p>
                        <p className="text-xs" style={{ color: "#6b7f8a" }}>{r.technician_name ?? "—"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p style={{ color: "var(--ink)" }}>{r.requester_name}</p>
                        <a href={`tel:${r.requester_phone.replace(/\s/g, "")}`} className="text-xs" style={{ color: "var(--cyan-deep)" }}>{r.requester_phone}</a>
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: "#4a5f6a", maxWidth: 280 }}>
                        {r.patient_name && <p>Pacient: <span style={{ color: "var(--ink)" }}>{r.patient_name}</span></p>}
                        {r.note && <p className="break-words">Poznámka: {r.note}</p>}
                        {r.cancel_reason && <p className="break-words" style={{ color: "var(--status-cancelled)" }}>Důvod: {r.cancel_reason}</p>}
                        {r.reschedule_count > 0 && <p>Přeloženo {r.reschedule_count}×</p>}
                        <p style={{ color: "#9aacb8" }}>Vytvořeno {fmtDay(r.created_at)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap" style={{ background: st.bg, color: st.color }}>
                          {STATUS_LABELS[r.status] ?? r.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
