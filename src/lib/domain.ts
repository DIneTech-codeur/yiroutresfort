export const TIMEZONE = "Africa/Porto-Novo";
export const DEFAULT_PLANS = [
  { key: "session", name: "Séance classique", price: 500, duration: 1, unit: "session", treadmill: false },
  { key: "session-plus", name: "Séance avec tapis roulant", price: 1000, duration: 1, unit: "session", treadmill: true },
  { key: "week", name: "1 semaine", price: 3000, duration: 7, unit: "day", treadmill: true },
  { key: "fortnight", name: "2 semaines", price: 7000, duration: 14, unit: "day", treadmill: true },
  { key: "month", name: "1 mois", price: 10000, duration: 1, unit: "month", treadmill: true },
];
export type Member = { id: string; code: string; name: string; phone: string; photo: string | null; birthDate: string | null; goal: string | null; notesPrivate?: string | null; status: string; joinedAt: string };
export type Plan = { id: string; key: string; name: string; price: number; duration: number; unit: string; treadmill: boolean };
export type Subscription = { id: string; memberId: string; planId: string; paymentId: string; planName: string; startsAt: string; endsAt: string; status: string };
export type Payment = { id: string; memberId: string; planId: string; planName: string; amount: number; method: string; reference: string; externalReference: string | null; status: string; cancellationReason: string | null; createdAt: string };
export type Visit = { id: string; memberId: string; paymentId: string | null; treadmill: boolean; status: string; occurredAt: string };
export type Equipment = { id: string; name: string; category: string; status: string; note: string | null; updatedAt: string };
export type Progress = { id: string; memberId: string; weight: string | null; performance: string | null; observation: string | null; createdAt: string };
export type Expense = { id: string; label: string; amount: number; createdAt: string };
export type Message = { id: string; memberId: string | null; text: string; createdAt: string };
export type Snapshot = {
  workspace: { id: string; name: string; demo: boolean; paymentMethods: string[]; phone: string | null; address: string | null; logo: string | null };
  user: { id: string; name: string; role: string; memberId: string | null; login: string; photo: string | null };
  members: Member[]; plans: Plan[]; subscriptions: Subscription[]; payments: Payment[]; visits: Visit[];
  equipment: Equipment[]; progress: Progress[]; expenses: Expense[]; messages: Message[]; accountMemberIds?: string[]; syncedAt: string;
};
export function dayKey(date: Date | string = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(date));
}
export function dayStart(date: Date | string = new Date()) { return new Date(dayKey(date) + "T00:00:00+01:00"); }
export function addDuration(start: Date, duration: number, unit: string): Date {
  if (unit !== "month") return new Date(start.getTime() + duration * 86400000);
  const local = new Date(start.getTime() + 3600000);
  const day = local.getUTCDate();
  local.setUTCDate(1); local.setUTCMonth(local.getUTCMonth() + duration);
  const last = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
  local.setUTCDate(Math.min(day, last));
  return new Date(local.getTime() - 3600000);
}
export function isActive(subscription: Subscription, now: Date = new Date()) {
  return subscription.status === "active" && new Date(subscription.startsAt) <= now && new Date(subscription.endsAt) > now;
}
export function currentSubscription(data: Snapshot, memberId: string) {
  return data.subscriptions.filter(s => s.memberId === memberId && isActive(s)).sort((a,b) => b.endsAt.localeCompare(a.endsAt))[0];
}
export function memberStatus(data: Snapshot, member: Member): "active" | "expired" | "session" | "inactive" {
  if (member.status === "inactive") return "inactive";
  if (currentSubscription(data, member.id)) return "active";
  if (data.subscriptions.some(s => s.memberId === member.id)) return "expired";
  return "session";
}
export function money(amount: number) { return new Intl.NumberFormat("fr-FR").format(amount); }
export function dateLabel(date: Date | string, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TIMEZONE, day: "numeric", month: "short", ...options }).format(new Date(date));
}
export function timeLabel(date: Date | string) { return new Intl.DateTimeFormat("fr-FR", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" }).format(new Date(date)); }
export function initials(name: string) { return name.split(" ").map(s => s[0]).filter(Boolean).slice(0,2).join("").toUpperCase(); }
export function daysLeft(end: string) { return Math.max(0, Math.ceil((new Date(end).getTime() - Date.now()) / 86400000)); }
export function revenue(payments: Payment[], from?: Date, until?: Date) {
  return payments.filter(p => p.status === "confirmed" && (!from || new Date(p.createdAt) >= from) && (!until || new Date(p.createdAt) < until)).reduce((sum,p) => sum + p.amount, 0);
}
export function csvCell(value: unknown) { const text = String(value ?? ""); return '"' + (/^[=+\-@\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"'; }

export function fullDateLabel(date: Date | string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TIMEZONE, day: "numeric", month: "long", year: "numeric" }).format(new Date(date));
}
export function latestSubscription(data: Snapshot, memberId: string) {
  return data.subscriptions
    .filter(s => s.memberId === memberId && s.status !== "cancelled")
    .sort((a, b) => b.endsAt.localeCompare(a.endsAt))[0];
}
export function renewalAlerts(data: Snapshot, now = new Date()) {
  return data.members.filter(m => m.status === "active").flatMap(member => {
    const records = data.subscriptions.filter(s => s.memberId === member.id && s.status === "active").sort((a,b) => b.endsAt.localeCompare(a.endsAt));
    const active = records.find(s => isActive(s, now));
    if (active) {
      const days = Math.ceil((new Date(active.endsAt).getTime() - now.getTime()) / 86400000);
      return days <= 3 ? [{ member, subscription: active, expiredToday: false, days }] : [];
    }
    const ended = records.find(s => new Date(s.endsAt) <= now && dayKey(s.endsAt) === dayKey(now));
    return ended ? [{ member, subscription: ended, expiredToday: true, days: 0 }] : [];
  }).sort((a,b) => a.subscription.endsAt.localeCompare(b.subscription.endsAt));
}
export function expiredMembers(data: Snapshot, now = new Date()) {
  return data.members.filter(m => m.status === "active").flatMap(member => {
    const records = data.subscriptions.filter(s => s.memberId === member.id && s.status !== "cancelled").sort((a, b) => b.endsAt.localeCompare(a.endsAt));
    if (!records.length || records.some(s => isActive(s, now))) return [];
    const last = records[0];
    if (new Date(last.endsAt) > now) return [];
    const expiredDays = Math.max(0, Math.floor((now.getTime() - new Date(last.endsAt).getTime()) / 86400000));
    return [{ member, subscription: last, expiredDays }];
  }).sort((a, b) => b.subscription.endsAt.localeCompare(a.subscription.endsAt));
}
export function normalizeWhatsAppPhone(raw: string, defaultCountryCode = "229") {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith("+");
  const hasDoubleZero = trimmed.startsWith("00");
  let digits = trimmed.replace(/\D/g, "");
  let assumedDefault = false;
  if (hasDoubleZero) {
    digits = digits.slice(2);
  } else if (!hasPlus && digits.length > 0 && !digits.startsWith(defaultCountryCode)) {
    // Numéro local béninois : 8 chiffres (ancien format) ou 10 chiffres commençant par 01 (format actuel)
    if (digits.length === 8 || (digits.length === 10 && digits.startsWith("01"))) {
      digits = defaultCountryCode + digits;
      assumedDefault = true;
    } else if (digits.length === 9 && digits.startsWith("0")) {
      digits = defaultCountryCode + digits.slice(1);
      assumedDefault = true;
    }
  }
  const valid = digits.length >= 8 && digits.length <= 15 && !/^0+$/.test(digits);
  const formatted = digits ? `+${digits}` : "";
  return { digits, formatted, valid, assumedDefault };
}
export function parseMemberQr(raw: string) {
  const match = raw.trim().match(/^YTF:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  return match ? match[1].toLowerCase() : null;
}
export function normalizeLogin(raw: string) {
  const value = raw.trim();
  if (value.includes("@")) return value.toLowerCase();
  const phone = normalizeWhatsAppPhone(value);
  return phone.valid ? phone.digits : value.toLowerCase();
}
export type ReminderKind = "expiring_soon" | "expires_today" | "expired" | "general";
export function buildWhatsAppReminder(params: {
  memberName: string;
  gymName?: string;
  kind: ReminderKind;
  expiresAt?: string | null;
}) {
  const firstName = params.memberName.trim().split(/\s+/)[0] || "ami sportif";
  const gym = params.gymName?.trim() || "Yirou Très Fort";
  const dateText = params.expiresAt ? fullDateLabel(params.expiresAt) : "";
  if (params.kind === "expiring_soon" && dateText) {
    return `Bonjour ${firstName} 👋, petit rappel de la salle ${gym} 💪. Ton abonnement arrive à expiration le ${dateText}. Pense à le renouveler pour continuer tes entraînements sans interruption. Nous serons ravis de te retrouver à la salle !`;
  }
  if (params.kind === "expires_today" && dateText) {
    return `Bonjour ${firstName} 👋, petit rappel de la salle ${gym} 💪. Ton abonnement arrive à expiration aujourd’hui (${dateText}). Pense à le renouveler pour continuer tes entraînements sans interruption. Nous serons ravis de te retrouver à la salle !`;
  }
  if (params.kind === "expired") {
    const suffix = dateText ? ` le ${dateText}` : "";
    return `Bonjour ${firstName} 👋, petit message de la salle ${gym} 💪. Ton abonnement est arrivé à expiration${suffix}. Pense à le renouveler pour reprendre tes entraînements sans perdre ton rythme. Nous serons ravis de te retrouver à la salle !`;
  }
  return `Bonjour ${firstName} 👋, petit message de la salle ${gym} 💪. Nous espérons te retrouver très bientôt pour continuer tes entraînements !`;
}
export function buildWhatsAppUrl(digits: string, text: string) {
  return `https://wa.me/${digits.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
export function hasRecentVisit(
  visits: Visit[],
  pendingVisits: { memberId: string; occurredAt: string }[],
  memberId: string,
  nowMs: number,
  windowMinutes = 15,
) {
  const threshold = windowMinutes * 60000;
  const confirmed = visits.find(
    v => v.memberId === memberId && v.status === "confirmed" && Math.abs(nowMs - new Date(v.occurredAt).getTime()) < threshold,
  );
  if (confirmed) return { kind: "confirmed" as const, occurredAt: confirmed.occurredAt };
  const queued = pendingVisits.find(
    v => v.memberId === memberId && Math.abs(nowMs - new Date(v.occurredAt).getTime()) < threshold,
  );
  if (queued) return { kind: "pending" as const, occurredAt: queued.occurredAt };
  return null;
}
