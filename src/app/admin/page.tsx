import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminSession } from "../../lib/admin-auth";
import { AdminShell } from "./_components/AdminShell";
import { db } from "../../../db";
import { dk_accounts, dk_reservations } from "../../../db/schema";
import { count, and, eq, gte, lt, ne, sql } from "drizzle-orm";
import { TwoWeekHeat, pragueDate, pragueMidnight, shiftDay } from "./_components/calendar";

export const dynamic = "force-dynamic";

const SECTIONS: { href: string; label: string; desc: string; fullOnly?: boolean }[] = [
  { href: "/admin/technici",     label: "Technici",            desc: "Správa techniků a jejich aktivace", fullOnly: true },
  { href: "/admin/kalendar",     label: "Google Kalendář",     desc: "Propojení kalendářů techniků", fullOnly: true },
  { href: "/admin/pracovni-doba",label: "Pracovní doba",       desc: "Dostupné hodiny každého technika" },
  { href: "/admin/sluzby",       label: "Služby",              desc: "CRUD ceníku, délky a příznaků" },
  { href: "/admin/ordinace",     label: "Ordinace",            desc: "Schvalování a správa klientských účtů" },
  { href: "/admin/vsechny-rezervace", label: "Všechny rezervace", desc: "Seznam všech rezervací s filtry" },
  { href: "/admin/rezervace",    label: "Čekající rezervace",  desc: "Potvrzení nebo odmítnutí rezervací" },
  { href: "/admin/nastaveni",    label: "Nastavení",           desc: "Globální pravidla rezervačního systému" },
];

export default async function AdminPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/prihlasit");

  // "Další týden" = 7 Prague calendar days starting today, matching the linked filter.
  const today = pragueDate(new Date());
  const weekFrom = pragueMidnight(today)!;
  const weekTo = pragueMidnight(shiftDay(today, 7))!;
  const heatTo = pragueMidnight(shiftDay(today, 14))!;
  const pragueDay = sql<string>`to_char(${dk_reservations.starts_at} at time zone 'Europe/Prague', 'YYYY-MM-DD')`;

  const [[{ total: practiceCount }], [{ total: reservationCount }], [{ total: nextWeekCount }], [{ total: pendingCount }], perDay] = await Promise.all([
    db.select({ total: count() }).from(dk_accounts),
    db.select({ total: count() }).from(dk_reservations).where(ne(dk_reservations.status, "cancelled")),
    db.select({ total: count() }).from(dk_reservations).where(
      and(
        gte(dk_reservations.starts_at, weekFrom),
        lt(dk_reservations.starts_at, weekTo),
        ne(dk_reservations.status, "cancelled"),
      )
    ),
    db.select({ total: count() }).from(dk_reservations).where(eq(dk_reservations.status, "pending")),
    db.select({ day: pragueDay, n: count() }).from(dk_reservations).where(
      and(
        gte(dk_reservations.starts_at, weekFrom),
        lt(dk_reservations.starts_at, heatTo),
        ne(dk_reservations.status, "cancelled"),
        ne(dk_reservations.status, "rejected"),
      )
    ).groupBy(pragueDay),
  ]);
  const dayCounts = new Map(perDay.map((r) => [r.day, Number(r.n)]));

  const nextWeekHref = `/admin/vsechny-rezervace?od=${today}&do=${shiftDay(today, 6)}`;

  const tiles = [
    { label: "Ordinací",         value: practiceCount,   href: "/admin/ordinace",   accent: "#1a3a7a", bg: "#f0f4ff", border: "#d0daf8" },
    { label: "Rezervace",        value: reservationCount, href: "/admin/vsechny-rezervace",  accent: "#1a6b3c", bg: "#f0faf5", border: "#b8e8d0" },
    { label: "Další týden",      value: nextWeekCount,    href: nextWeekHref,  accent: "#7a5200", bg: "#fffbea", border: "#f0d88a" },
    { label: "Ke schválení",     value: pendingCount,     href: "/admin/rezervace", accent: "#8a2a1c", bg: pendingCount > 0 ? "#fdecea" : "#fff6f5", border: pendingCount > 0 ? "#efa79c" : "#f5d3cd" },
  ];

  return (
    <AdminShell>
      <div className="px-4 sm:px-8 py-6 sm:py-10 flex flex-col gap-8 sm:gap-10">

        {/* Summary tiles */}
        <div>
          <h1 className="text-2xl font-bold mb-1" style={{ color: "var(--ink)", fontVariationSettings: "'wdth' 112" }}>Přehled</h1>
          <p className="text-sm mb-6" style={{ color: "#6b7f8a" }}>Souhrn stavu systému.</p>
          <div className="grid grid-cols-4 gap-2 sm:gap-4 max-w-3xl">
            {tiles.map((t) => (
              <Link key={t.label} href={t.href}
                className="rounded-xl border px-1.5 min-[380px]:px-2 py-2.5 sm:px-5 justify-between sm:py-4 flex flex-col gap-0.5 sm:gap-1 min-w-0 transition-opacity hover:opacity-80"
                style={{ background: t.bg, borderColor: t.border }}>
                <p className="text-[10px] min-[380px]:text-[11px] sm:text-xs font-medium leading-tight break-words" style={{ color: t.accent }}>{t.label}</p>
                <p className="text-2xl sm:text-4xl font-bold tabular-nums sm:mt-1" style={{ color: t.accent, fontVariationSettings: "'wdth' 112" }}>
                  {t.value}
                </p>
              </Link>
            ))}
          </div>
        </div>

        {/* Next 14 days heat calendar */}
        <div className="max-w-3xl">
          <div className="flex items-baseline justify-between gap-3 mb-3">
            <p className="text-sm font-semibold" style={{ color: "#6b7f8a" }}>Příštích 14 dní</p>
            <Link href="/admin/vsechny-rezervace?zobrazeni=kalendar" className="text-xs font-medium" style={{ color: "var(--cyan-deep)" }}>
              Celý kalendář →
            </Link>
          </div>
          <TwoWeekHeat
            today={today}
            counts={dayCounts}
            hrefFor={(d) => `/admin/vsechny-rezervace?zobrazeni=kalendar&mesic=${d.slice(0, 7)}&den=${d}`}
          />
        </div>

        {/* Navigation sections */}
        <div>
          <p className="text-sm font-semibold mb-4" style={{ color: "#6b7f8a" }}>Sekce</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 max-w-3xl">
            {SECTIONS.filter((s) => !s.fullOnly || session.adminRole === "full").map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="bg-white rounded-xl border px-5 py-4 flex flex-col gap-1 hover:border-[var(--cyan)] transition-colors"
                style={{ borderColor: "var(--line)" }}
              >
                <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{s.label}</p>
                <p className="text-xs" style={{ color: "#6b7f8a" }}>{s.desc}</p>
              </Link>
            ))}
          </div>
        </div>

      </div>
    </AdminShell>
  );
}
