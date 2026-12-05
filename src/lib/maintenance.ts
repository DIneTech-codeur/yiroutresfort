import { and, eq, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";

/**
 * Entretien de la base :
 * - supprime les espaces de DÉMONSTRATION (demo = true) plus vieux que DEMO_TTL_HOURS (24 h par défaut) ;
 * - supprime les sessions expirées et les compteurs de tentatives périmés ;
 * - efface les liens d'activation expirés.
 * Les données réelles (workspace demo = false) ne sont jamais touchées.
 */
export async function runMaintenance() {
  const ttlHours = Math.max(1, Number(process.env.DEMO_TTL_HOURS ?? 24));
  const cutoff = new Date(Date.now() - ttlHours * 3600000);
  const now = new Date();
  const old = await db.select({ id: s.workspaces.id }).from(s.workspaces).where(and(eq(s.workspaces.demo, true), lt(s.workspaces.createdAt, cutoff))).limit(200);
  for (const { id } of old) {
    await db.transaction(async tx => {
      const userIds = tx.select({ id: s.users.id }).from(s.users).where(eq(s.users.workspaceId, id));
      await tx.delete(s.audit).where(eq(s.audit.workspaceId, id));
      await tx.delete(s.messages).where(eq(s.messages.workspaceId, id));
      await tx.delete(s.expenses).where(eq(s.expenses.workspaceId, id));
      await tx.delete(s.progress).where(eq(s.progress.workspaceId, id));
      await tx.delete(s.equipment).where(eq(s.equipment.workspaceId, id));
      await tx.delete(s.visits).where(eq(s.visits.workspaceId, id));
      await tx.delete(s.subscriptions).where(eq(s.subscriptions.workspaceId, id));
      await tx.delete(s.payments).where(eq(s.payments.workspaceId, id));
      await tx.delete(s.plans).where(eq(s.plans.workspaceId, id));
      await tx.delete(s.sessions).where(inArray(s.sessions.userId, userIds));
      await tx.delete(s.users).where(eq(s.users.workspaceId, id));
      await tx.delete(s.members).where(eq(s.members.workspaceId, id));
      await tx.delete(s.workspaces).where(and(eq(s.workspaces.id, id), eq(s.workspaces.demo, true)));
    });
  }
  const sessions = await db.delete(s.sessions).where(lt(s.sessions.expiresAt, now)).returning({ id: s.sessions.tokenHash });
  const attempts = await db.delete(s.loginAttempts).where(lt(s.loginAttempts.resetAt, now)).returning({ key: s.loginAttempts.key });
  await db.update(s.members).set({ activationHash: null, activationExpires: null }).where(lt(s.members.activationExpires, now));
  return { demoWorkspacesDeleted: old.length, sessionsDeleted: sessions.length, attemptsDeleted: attempts.length };
}
