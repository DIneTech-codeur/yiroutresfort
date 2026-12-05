/**
 * Récupération du compte coach (aucun e-mail automatique n'existe) :
 *   COACH_EMAIL=coach@exemple.com NEW_COACH_PASSWORD='un-mot-de-passe-long' npx tsx scripts/reset-coach-password.ts
 * À lancer depuis une machine de confiance, avec DATABASE_URL pointant sur la base de la salle.
 */
import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import * as s from "../src/db/schema";
import { hashPassword } from "../src/lib/auth";

async function main() {
  const email = process.env.COACH_EMAIL?.trim().toLowerCase();
  const password = process.env.NEW_COACH_PASSWORD;
  if (!email || !password || password.length < 12) throw new Error("COACH_EMAIL et NEW_COACH_PASSWORD (12 caractères minimum) sont obligatoires.");
  const [user] = await db.select().from(s.users).where(and(eq(s.users.login, email), eq(s.users.role, "admin"))).limit(1);
  if (!user) throw new Error("Aucun compte coach avec cet e-mail.");
  await db.update(s.users).set({ passwordHash: hashPassword(password) }).where(eq(s.users.id, user.id));
  await db.delete(s.sessions).where(eq(s.sessions.userId, user.id));
  await db.insert(s.audit).values({ workspaceId: user.workspaceId, actorId: user.id, action: "coach.password.reset.cli" });
  console.log("Mot de passe du coach réinitialisé. Les anciennes sessions sont fermées.");
}
main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => pool.end());
