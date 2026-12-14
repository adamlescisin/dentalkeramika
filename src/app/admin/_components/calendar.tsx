import Link from "next/link";

/** Shared date helpers + heat-colour calendar pieces for the admin pages. */

export const TZ = "Europe/Prague";
export const WEEKDAYS_CS = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
export const MONTHS_CS = [
  "Leden", "Únor", "Březen", "Duben", "Květen", "Červen",
  "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec",
];

/** YYYY-MM-DD of an instant in Prague. */
export function pragueDate(d: Date): string {
  return d.toLocaleDateString("sv-SE", { timeZone: TZ });
}

/** UTC instant of 00:00 Europe/Prague on a YYYY-MM-DD date. */
export function pragueMidnight(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  if (isNaN(utc.getTime())) return null;
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(utc)) % 24;
  return new Date(utc.getTime() - h * 3600_000);
}

/** Calendar arithmetic on YYYY-MM-DD strings. */
export function shiftDay(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

// Light → dark brand cyan; index 0 = no reservations.
const HEAT = ["#ffffff", "#dff2f7", "#b3e0ec", "#6cc1da", "#0697BC", "#046B87"];

/** Background/text colour for a day with `count` reservations, scaled to `max`. */
export function heatStyle(count: number, max: number): { background: string; color: string; borderColor: string } {
  if (count <= 0) return { background: HEAT[0], color: "#9aacb8", borderColor: "var(--line)" };
  const scale = Math.max(max, 5);
  const level = Math.min(5, Math.max(1, Math.ceil((count / scale) * 5)));
  return {
    background: HEAT[level],
    color: level >= 4 ? "#fff" : "var(--ink)",
    borderColor: level >= 4 ? HEAT[level] : "#bfe3ee",
  };
}

export function HeatLegend({ max }: { max: number }) {
  const scale = Math.max(max, 5);
  return (
    <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "#6b7f8a" }}>
      <span>Méně</span>
      {HEAT.map((c, i) => (
        <span
          key={c}
          title={i === 0 ? "0" : `${Math.floor(((i - 1) / 5) * scale) + 1}+`}
          className="inline-block w-3.5 h-3.5 rounded-[4px] border"
          style={{ background: c, borderColor: i === 0 ? "var(--line)" : c }}
        />
      ))}
      <span>Více</span>
    </div>
  );
}

/**
 * Compact two-week heat strip: 7 columns (Po–Ne), starting today.
 * Leading cells before today in the first week are left blank.
 */
export function TwoWeekHeat({
  today,
  counts,
  hrefFor,
}: {
  today: string;
  counts: Map<string, number>;
  hrefFor: (date: string) => string;
}) {
  const days = Array.from({ length: 14 }, (_, i) => shiftDay(today, i));
  const lead = weekdayIndex(today);
  const max = Math.max(0, ...days.map((d) => counts.get(d) ?? 0));
  const cells: (string | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);

  return (
    <div className="bg-white rounded-xl border p-3 sm:p-4" style={{ borderColor: "var(--line)" }}>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1">
        {WEEKDAYS_CS.map((w) => (
          <div key={w} className="text-center text-[11px] font-semibold uppercase" style={{ color: "#9aacb8", letterSpacing: "0.05em" }}>{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((d, i) => {
          if (!d) return <div key={`b${i}`} />;
          const n = counts.get(d) ?? 0;
          const st = heatStyle(n, max);
          const [, m, day] = d.split("-").map(Number);
          const isToday = d === today;
          return (
            <Link
              key={d}
              href={hrefFor(d)}
              title={`${day}. ${m}. — ${n} rezervací`}
              className="rounded-lg border flex flex-col items-center justify-center py-1.5 sm:py-2.5 transition-transform hover:scale-[1.04]"
              style={{ ...st, outline: isToday ? "2px solid var(--ink)" : undefined, outlineOffset: isToday ? 1 : undefined }}
            >
              <span className="text-[10px] sm:text-xs leading-none opacity-80 tabular-nums">{day}.{m}.</span>
              <span className="text-base sm:text-xl font-bold leading-tight tabular-nums">{n}</span>
            </Link>
          );
        })}
      </div>
      <div className="flex justify-end mt-3"><HeatLegend max={max} /></div>
    </div>
  );
}
