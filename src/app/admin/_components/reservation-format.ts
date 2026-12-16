// Shared reservation labels/colours/formatters for the admin reservation views.

export type AdminReservationRow = {
  id: string;
  account_id: string;
  starts_at: Date;
  ends_at: Date;
  status: string;
  requester_name: string;
  requester_phone: string;
  patient_name: string | null;
  note: string | null;
  cancel_reason: string | null;
  reschedule_count: number;
  created_at: Date;
  account_name: string;
  service_name: string;
  location_label: string;
  location_street: string;
  location_city: string;
  location_zip: string;
  technician_name: string | null;
};

export const STATUS_LABELS: Record<string, string> = {
  pending: "Čeká na potvrzení",
  confirmed: "Potvrzeno",
  rescheduled: "Přeloženo",
  cancelled: "Zrušeno",
  completed: "Dokončeno",
  no_show: "Nedostavil se",
  rejected: "Odmítnuto",
};

export const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  pending: { bg: "#fffbea", color: "#7a5200" },
  confirmed: { bg: "#f0faf5", color: "#1a6b3c" },
  rescheduled: { bg: "#e8f6fa", color: "#046B87" },
  cancelled: { bg: "#fff5f5", color: "#7a1a1a" },
  completed: { bg: "#f0f4ff", color: "#1a3a7a" },
  no_show: { bg: "#fff5f5", color: "#7a1a1a" },
  rejected: { bg: "#fff5f5", color: "#7a1a1a" },
};

/** Statuses an admin can still cancel/decline (and so free the calendar slot). */
export const CANCELLABLE = new Set(["pending", "confirmed", "rescheduled"]);
export function isCancellable(status: string): boolean {
  return CANCELLABLE.has(status);
}

export function fmtDay(d: Date): string {
  return d.toLocaleDateString("cs-CZ", {
    timeZone: "Europe/Prague",
    weekday: "short",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
}

export function fmtTime(d: Date): string {
  return d.toLocaleTimeString("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });
}
