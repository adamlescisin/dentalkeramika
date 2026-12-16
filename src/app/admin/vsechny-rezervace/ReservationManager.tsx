"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  type AdminReservationRow,
  STATUS_LABELS,
  STATUS_COLORS,
  isCancellable,
  fmtDay,
  fmtTime,
} from "../_components/reservation-format";

type Variant = "list" | "day";

export function ReservationManager({ variant, rows }: { variant: Variant; rows: AdminReservationRow[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [modalFor, setModalFor] = useState<string[] | null>(null); // ids to cancel, or null = closed
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const cancellableIds = useMemo(() => rows.filter((r) => isCancellable(r.status)).map((r) => r.id), [rows]);
  const allSelected = cancellableIds.length > 0 && cancellableIds.every((id) => selected.has(id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(cancellableIds));
  }
  function clearSelection() {
    setSelected(new Set());
  }

  async function doCancel(ids: string[]) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/dk/v1/admin/reservations/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, reason: reason.trim() || undefined }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError((body as { error?: string }).error ?? "Zrušení se nezdařilo.");
        setBusy(false);
        return;
      }
      const { cancelled = 0, skipped = 0, failed = 0 } = body as { cancelled: number; skipped: number; failed: number };
      const parts = [`Zrušeno: ${cancelled}`];
      if (skipped) parts.push(`přeskočeno: ${skipped}`);
      if (failed) parts.push(`chyb: ${failed}`);
      setNotice(parts.join(" · "));
      setModalFor(null);
      setReason("");
      clearSelection();
      router.refresh();
    } catch {
      setError("Síťová chyba. Zkuste to prosím znovu.");
    } finally {
      setBusy(false);
    }
  }

  const modalCount = modalFor?.length ?? 0;

  return (
    <>
      {notice && (
        <div className="rounded-xl border px-4 py-3 text-sm" style={{ background: "#f0faf5", borderColor: "#b8e8d0", color: "#1a6b3c" }}>
          {notice}
        </div>
      )}

      {variant === "list" ? (
        <div className="bg-white rounded-xl border overflow-x-auto" style={{ borderColor: "var(--line)" }}>
          <table className="w-full text-sm" style={{ minWidth: 1020 }}>
            <thead>
              <tr className="text-left text-xs uppercase" style={{ color: "#6b7f8a", letterSpacing: "0.05em", background: "var(--porcelain)" }}>
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Vybrat vše"
                    checked={allSelected}
                    disabled={cancellableIds.length === 0}
                    onChange={toggleAll}
                    style={{ width: 16, height: 16, accentColor: "var(--cyan)" }}
                  />
                </th>
                <th className="px-4 py-3 font-semibold">Termín</th>
                <th className="px-4 py-3 font-semibold">Ordinace a adresa</th>
                <th className="px-4 py-3 font-semibold">Služba / technik</th>
                <th className="px-4 py-3 font-semibold">Objednal</th>
                <th className="px-4 py-3 font-semibold">Detaily</th>
                <th className="px-4 py-3 font-semibold">Stav</th>
                <th className="px-4 py-3 font-semibold text-right">Akce</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = STATUS_COLORS[r.status] ?? { bg: "#f5f5f5", color: "#4a5a66" };
                const canCancel = isCancellable(r.status);
                const inactive = r.status === "cancelled" || r.status === "rejected";
                const checked = selected.has(r.id);
                return (
                  <tr
                    key={r.id}
                    className="align-top border-t"
                    style={{ borderColor: "var(--line)", opacity: inactive ? 0.65 : 1, background: checked ? "#f0f9fb" : undefined }}
                  >
                    <td className="px-3 py-3">
                      {canCancel && (
                        <input
                          type="checkbox"
                          aria-label="Vybrat rezervaci"
                          checked={checked}
                          onChange={() => toggle(r.id)}
                          style={{ width: 16, height: 16, accentColor: "var(--cyan)" }}
                        />
                      )}
                    </td>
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
                    <td className="px-4 py-3 text-right">
                      {canCancel && (
                        <button
                          onClick={() => { setModalFor([r.id]); setReason(""); setError(null); }}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg border whitespace-nowrap"
                          style={{ borderColor: "#f0c0b8", color: "var(--status-cancelled)" }}
                        >
                          {r.status === "pending" ? "Odmítnout" : "Zrušit"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r) => {
            const st = STATUS_COLORS[r.status] ?? { bg: "#f5f5f5", color: "#4a5a66" };
            const canCancel = isCancellable(r.status);
            const inactive = r.status === "cancelled" || r.status === "rejected";
            const checked = selected.has(r.id);
            return (
              <div
                key={r.id}
                className="bg-white rounded-xl border p-3 sm:p-4 flex gap-3"
                style={{ borderColor: "var(--line)", opacity: inactive ? 0.65 : 1, background: checked ? "#f0f9fb" : undefined }}
              >
                <div className="pt-0.5">
                  {canCancel && (
                    <input
                      type="checkbox"
                      aria-label="Vybrat rezervaci"
                      checked={checked}
                      onChange={() => toggle(r.id)}
                      style={{ width: 16, height: 16, accentColor: "var(--cyan)" }}
                    />
                  )}
                </div>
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
                  {r.cancel_reason && <p className="text-xs break-words" style={{ color: "var(--status-cancelled)" }}>Důvod: {r.cancel_reason}</p>}
                  {canCancel && (
                    <div className="pt-1">
                      <button
                        onClick={() => { setModalFor([r.id]); setReason(""); setError(null); }}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg border"
                        style={{ borderColor: "#f0c0b8", color: "var(--status-cancelled)" }}
                      >
                        {r.status === "pending" ? "Odmítnout" : "Zrušit"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating bulk-action bar */}
      {selected.size > 0 && (
        <div
          className="fixed left-1/2 -translate-x-1/2 bottom-5 z-40 flex items-center gap-3 rounded-full border px-4 py-2.5 shadow-lg"
          style={{ background: "#fff", borderColor: "var(--line)", boxShadow: "0 8px 24px rgba(35,50,61,0.18)" }}
        >
          <span className="text-sm font-semibold tabular-nums" style={{ color: "var(--ink)" }}>{selected.size} vybráno</span>
          <button
            onClick={() => { setModalFor([...selected]); setReason(""); setError(null); }}
            className="text-sm font-semibold px-4 py-1.5 rounded-full text-white"
            style={{ background: "var(--status-cancelled)" }}
          >
            Zrušit vybrané
          </button>
          <button onClick={clearSelection} className="text-sm px-2 py-1.5" style={{ color: "#6b7f8a" }}>
            Zrušit výběr
          </button>
        </div>
      )}

      {/* Confirm modal */}
      {modalFor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(35,50,61,0.45)" }}
          onClick={() => !busy && setModalFor(null)}
        >
          <div
            className="bg-white rounded-2xl border w-full max-w-md p-6 flex flex-col gap-4"
            style={{ borderColor: "var(--line)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h2 className="text-lg font-bold" style={{ color: "var(--ink)", fontVariationSettings: "'wdth' 112" }}>
                {modalCount === 1 ? "Zrušit rezervaci" : `Zrušit ${modalCount} rezervací`}
              </h2>
              <p className="text-sm mt-1" style={{ color: "#6b7f8a" }}>
                Termíny se uvolní a odpovídající události se odstraní z Google Kalendáře. Objednateli odejde e-mail. Akci nelze vrátit zpět.
              </p>
            </div>

            <div>
              <label htmlFor="cancel-reason" className="text-xs font-medium block mb-1" style={{ color: "#6b7f8a" }}>
                Důvod zrušení (nepovinné)
              </label>
              <textarea
                id="cancel-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Např. technik nedostupný, duplicitní rezervace…"
                className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
                style={{ borderColor: "var(--line)", color: "var(--ink)" }}
              />
            </div>

            {error && (
              <div className="rounded-lg px-3 py-2 text-sm border" style={{ background: "#fff5f5", borderColor: "#f0c0b8", color: "#7a1a1a" }}>
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setModalFor(null)}
                disabled={busy}
                className="px-4 py-2 rounded-lg text-sm border bg-white"
                style={{ borderColor: "var(--line)", color: "var(--ink)" }}
              >
                Zpět
              </button>
              <button
                onClick={() => doCancel(modalFor)}
                disabled={busy}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                style={{ background: "var(--status-cancelled)" }}
              >
                {busy ? "Ruším…" : modalCount === 1 ? "Zrušit rezervaci" : `Zrušit ${modalCount} rezervací`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
