import { db } from "@/db";
import * as s from "@/db/schema";
import { eq, and, desc, or, isNull } from "drizzle-orm";
import type { currentUser } from "./auth";
export async function getSnapshot(auth: NonNullable<Awaited<ReturnType<typeof currentUser>>>) {
  const { user, workspace } = auth; const admin = user.role === "admin";
  if (!admin && !user.memberId) throw new Error("Compte membre incomplet.");
  const memberId = user.memberId ?? "00000000-0000-0000-0000-000000000000";
  const [members, plans, subscriptions, payments, visits, equipment, progress, expenses, messages] = await Promise.all([
    db.select({ id: s.members.id, code: s.members.code, name: s.members.name, phone: s.members.phone, photo: s.members.photo, birthDate: s.members.birthDate, goal: s.members.goal, status: s.members.status, joinedAt: s.members.joinedAt, ...(admin ? { notesPrivate: s.members.notesPrivate } : {}) }).from(s.members).where(and(eq(s.members.workspaceId, workspace.id), admin ? undefined : eq(s.members.id, memberId))).orderBy(desc(s.members.joinedAt)),
    db.select().from(s.plans).where(eq(s.plans.workspaceId, workspace.id)).orderBy(s.plans.price),
    db.select().from(s.subscriptions).where(and(eq(s.subscriptions.workspaceId, workspace.id), admin ? undefined : eq(s.subscriptions.memberId, memberId))).orderBy(desc(s.subscriptions.endsAt)),
    db.select().from(s.payments).where(and(eq(s.payments.workspaceId, workspace.id), admin ? undefined : eq(s.payments.memberId, memberId))).orderBy(desc(s.payments.createdAt)),
    db.select().from(s.visits).where(and(eq(s.visits.workspaceId, workspace.id), admin ? undefined : eq(s.visits.memberId, memberId))).orderBy(desc(s.visits.occurredAt)),
    admin ? db.select().from(s.equipment).where(eq(s.equipment.workspaceId, workspace.id)).orderBy(s.equipment.name) : [],
    db.select().from(s.progress).where(and(eq(s.progress.workspaceId, workspace.id), admin ? undefined : eq(s.progress.memberId, memberId))).orderBy(desc(s.progress.createdAt)),
    admin ? db.select().from(s.expenses).where(eq(s.expenses.workspaceId, workspace.id)).orderBy(desc(s.expenses.createdAt)) : [],
    db.select().from(s.messages).where(and(eq(s.messages.workspaceId, workspace.id), admin ? undefined : or(eq(s.messages.memberId, memberId), isNull(s.messages.memberId)))).orderBy(desc(s.messages.createdAt)),
  ]);
  const accountMemberIds = admin
    ? (await db.select({ memberId: s.users.memberId }).from(s.users).where(and(eq(s.users.workspaceId, workspace.id), eq(s.users.role, "member")))).flatMap(r => (r.memberId ? [r.memberId] : []))
    : undefined;
  return { workspace: { id: workspace.id, name: workspace.name, demo: workspace.demo, paymentMethods: workspace.paymentMethods, phone: workspace.phone, address: workspace.address, logo: workspace.logo }, user: { id: user.id, name: user.name, role: user.role, memberId: user.memberId, login: user.login, photo: user.photo }, members, plans, subscriptions, payments, visits, equipment, progress, expenses, messages, accountMemberIds, syncedAt: new Date().toISOString() };
}
