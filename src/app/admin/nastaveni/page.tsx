"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "../_components/AdminShell";

type Rules = {
  slot_step_min: number;
  lead_time_hours: number;
  reschedule_cutoff_hours: number;
  max_self_reschedules: number;
  horizon_days: number;
  gcal_overrun_buffer_min: number;
  buffers_inside_working_hours: boolean;
  contact_phone: string | null;
  support_email: string | null;
};

const BOOKING_FIELDS: { key: keyof Rules; label: string; desc: string; type: "number" | "boolean"; unit?: string }[] = [
  { key: "slot_step_min",                label: "Krok slotu",             desc: "Rozestup mezi nabízenými sloty.",              type: "number",  unit: "min" },
  { key: "lead_time_hours",              label: "Minimální předstih",     desc: "Kolik hodin předem lze rezervovat.",            type: "number",  unit: "h"   },
  { key: "reschedule_cutoff_hours",      label: "Uzávěrka přesunu",       desc: "Do kolika hodin před termínem lze přesunout.", type: "number",  unit: "h"   },
  { key: "max_self_reschedules",         label: "Max. přesuny klientem",  desc: "Kolikrát smí klient přesunout jednu rezervaci.", type: "number"        },
  { key: "horizon_days",                 label: "Horizont nabídky",       desc: "Kolik dní dopředu se zobrazují sloty.",         type: "number",  unit: "dní" },
  { key: "gcal_overrun_buffer_min",      label: "Rezerva po obsazení v Google kalendáři", desc: "Volný čas na přesah/odjezd po každém bloku obsazeném v Google kalendáři.", type: "number", unit: "min" },
  { key: "buffers_inside_working_hours", label: "Buffery uvnitř směny",   desc: "Buffer před/po termínu musí být v pracovní době.", type: "boolean"      },
];

const CONTACT_FIELDS: { key: "contact_phone" | "support_email"; label: string; desc: string; placeholder: string }[] = [
  { key: "contact_phone", label: "Kontakt na specialistu", desc: "Telefonní číslo zobrazené klientům v portálu.", placeholder: "+420 123 456 789" },
  { key: "support_email", label: "Podpora portálu",        desc: "E-mail technické podpory zobrazený klientům.",  placeholder: "podpora@example.cz" },
];

export default function AdminNastaveni() {
  const [rules, setRules] = useState<Rules | null>(null);
  const [draft, setDraft] = useState<Rules | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/dk/v1/admin/booking-rules");
    const json = await res.json();
    setRules(json.data ?? null);
    setDraft(json.data ?? null);
    setLoading(false);
  }

  function patch(key: keyof Rules, value: number | boolean | string | null) {
    setDraft((prev) => prev ? { ...prev, [key]: value } : prev);
    setSaved(false);
  }

  async function save() {
    if (!draft) return;
    setSaving(true); setError(null); setSaved(false);
    const res = await fetch("/api/dk/v1/admin/booking-rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (res.ok) { const json = await res.json(); setRules(json.data); setSaved(true); }
    else { const b = await res.json().catch(() => ({})); setError((b as { error?: string }).error ?? "Uložení se nezdařilo."); }
    setSaving(false);
  }

  const [digestState, setDigestState] = useState<{ ok: boolean; text: string } | null>(null);
  const [digestSending, setDigestSending] = useState(false);

  async function sendTestDigest() {
    setDigestSending(true); setDigestState(null);
    try {
      const res = await fetch("/api/cron/weekly-digest");
      const json = await res.json().catch(() => ({})) as { ok?: boolean; error?: string; reservations?: number; sent?: string[]; errors?: string[] };
      if (!res.ok || json.error) {
        setDigestState({ ok: false, text: json.error ?? "Odeslání se nezdařilo." });
      } else if (json.errors?.length) {
        setDigestState({ ok: false, text: `Některé e-maily se nepodařilo odeslat: ${json.errors.join("; ")}` });
      } else {
        setDigestState({ ok: true, text: `Odesláno ${json.sent?.length ?? 0} testovacích e-mailů (rezervací v týdnu: ${json.reservations ?? 0}). Všechny přišly jen na váš e-mail.` });
      }
    } catch {
      setDigestState({ ok: false, text: "Síťová chyba." });
    }
    setDigestSending(false);
  }

  const isDirty = rules && draft && JSON.stringify(rules) !== JSON.stringify(draft);

  return (
    <AdminShell>
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold mb-1" style={{ color: "var(--ink)", fontVariationSettings: "'wdth' 112" }}>Nastavení</h1>
          <p className="text-sm" style={{ color: "#6b7f8a" }}>Globální pravidla rezervačního systému.</p>
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "var(--cyan)" }} /></div>
        ) : !draft ? (
          <div className="bg-white rounded-xl border p-6 text-sm" style={{ borderColor: "var(--line)", color: "#6b7f8a" }}>Pravidla nejsou k dispozici.</div>
        ) : (
          <>
            <div>
              <h2 className="text-sm font-semibold mb-2" style={{ color: "var(--ink)" }}>Pravidla rezervací</h2>
              <div className="bg-white rounded-xl border divide-y overflow-hidden" style={{ borderColor: "var(--line)" }}>
                {BOOKING_FIELDS.map(({ key, label, desc, type, unit }) => (
                  <div key={key} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{label}</p>
                      <p className="text-xs mt-0.5" style={{ color: "#6b7f8a" }}>{desc}</p>
                    </div>
                    {type === "boolean" ? (
                      <label className="flex items-center gap-2 cursor-pointer shrink-0">
                        <input type="checkbox" checked={!!draft[key]} onChange={(e) => patch(key, e.target.checked)}
                          className="w-5 h-5 rounded" style={{ accentColor: "var(--cyan)" }} />
                        <span className="text-sm" style={{ color: "var(--ink)" }}>{draft[key] ? "Ano" : "Ne"}</span>
                      </label>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input type="number" value={draft[key] as number} onChange={(e) => patch(key, Number(e.target.value))} min={0}
                          className="w-20 border rounded-lg px-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2"
                          style={{ borderColor: "var(--line)", color: "var(--ink)" }} />
                        {unit && <span className="text-xs" style={{ color: "#6b7f8a" }}>{unit}</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold mb-2" style={{ color: "var(--ink)" }}>Kontaktní údaje pro klienty</h2>
              <div className="bg-white rounded-xl border divide-y overflow-hidden" style={{ borderColor: "var(--line)" }}>
                {CONTACT_FIELDS.map(({ key, label, desc, placeholder }) => (
                  <div key={key} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{label}</p>
                      <p className="text-xs mt-0.5" style={{ color: "#6b7f8a" }}>{desc}</p>
                    </div>
                    <input
                      type="text"
                      value={draft[key] ?? ""}
                      onChange={(e) => patch(key, e.target.value || null as unknown as string)}
                      placeholder={placeholder}
                      className="w-48 border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 shrink-0"
                      style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {error && <div className="rounded-xl p-4 border text-sm" style={{ background: "#fff5f5", borderColor: "#f07a7a", color: "#7a1a1a" }}>{error}</div>}
            {saved && <div className="rounded-xl p-4 border text-sm" style={{ background: "#f0faf5", borderColor: "#52c87a", color: "#1a6b3c" }}>Nastavení uloženo.</div>}

            <div className="flex justify-end">
              <button onClick={save} disabled={saving || !isDirty}
                className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-40" style={{ background: "var(--cyan)" }}>
                {saving ? "Ukládám…" : "Uložit nastavení"}
              </button>
            </div>

            <div>
              <h2 className="text-sm font-semibold mb-2" style={{ color: "var(--ink)" }}>Týdenní přehled rezervací</h2>
              <div className="bg-white rounded-xl border px-5 py-4 flex flex-col gap-3" style={{ borderColor: "var(--line)" }}>
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <p className="text-xs flex-1 min-w-[200px]" style={{ color: "#6b7f8a" }}>
                    Odesílá se automaticky každou neděli v 15:00 technikům a administrátorovi. Test pošle všechny verze přehledu na příští týden pouze na váš e-mail.
                  </p>
                  <button onClick={sendTestDigest} disabled={digestSending}
                    className="px-4 py-2 rounded-lg text-sm font-semibold border disabled:opacity-50"
                    style={{ borderColor: "var(--cyan)", color: "var(--cyan-deep)", background: "#fff" }}>
                    {digestSending ? "Odesílám…" : "Odeslat testovací přehled"}
                  </button>
                </div>
                {digestState && (
                  <p className="text-sm" style={{ color: digestState.ok ? "var(--status-confirmed)" : "var(--status-cancelled)" }}>{digestState.text}</p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
