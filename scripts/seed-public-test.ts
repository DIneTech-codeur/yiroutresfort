import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import * as s from "../src/db/schema";
import { hashPassword } from "../src/lib/auth";
import { createDemo } from "../src/lib/demo";

const COACH_LOGIN = (process.env.TEST_COACH_LOGIN || "coach@yirou.test").toLowerCase();
const MEMBER1_LOGIN = (process.env.TEST_MEMBER1_LOGIN || "koffi@yirou.test").toLowerCase();
const MEMBER2_LOGIN = (process.env.TEST_MEMBER2_LOGIN || "grace@yirou.test").toLowerCase();
const COACH_PASSWORD = process.env.TEST_COACH_PASSWORD || "";
const MEMBER1_PASSWORD = process.env.TEST_MEMBER1_PASSWORD || "";
const MEMBER2_PASSWORD = process.env.TEST_MEMBER2_PASSWORD || "";

async function main() {
  if (!COACH_PASSWORD || !MEMBER1_PASSWORD || !MEMBER2_PASSWORD) {
    throw new Error("TEST_COACH_PASSWORD, TEST_MEMBER1_PASSWORD et TEST_MEMBER2_PASSWORD doivent être définis dans .env");
  }
  for (const [label, value] of [["coach", COACH_PASSWORD], ["membre1", MEMBER1_PASSWORD], ["membre2", MEMBER2_PASSWORD]] as const) {
    if (value.length < 12) throw new Error(`Le mot de passe test ${label} doit contenir au moins 12 caractères.`);
  }

  const existing = await db.select().from(s.users).where(eq(s.users.login, COACH_LOGIN)).limit(1);
  let workspaceId: string;
  if (existing.length) {
    workspaceId = existing[0].workspaceId;
    console.log("Espace test existant réutilisé :", workspaceId);
  } else {
    console.log("Création d'un espace de démonstration complet pour le test public...");
    const adminId = await createDemo();
    const [admin] = await db.select().from(s.users).where(eq(s.users.id, adminId)).limit(1);
    if (!admin) throw new Error("Administrateur de démonstration introuvable après création.");
    workspaceId = admin.workspaceId;
    console.log("Nouvel espace test créé :", workspaceId);
  }

  await db.update(s.workspaces).set({ name: "Yirou Très Fort - Test Public", demo: true }).where(eq(s.workspaces.id, workspaceId));

  const [coach] = await db.select().from(s.users).where(eq(s.users.login, COACH_LOGIN)).limit(1);
  if (coach) {
    await db.update(s.users).set({ workspaceId, role: "admin", memberId: null, name: "Coach Yirou (Test)", passwordHash: hashPassword(COACH_PASSWORD) }).where(eq(s.users.id, coach.id));
  } else {
    const admins = await db.select().from(s.users).where(eq(s.users.workspaceId, workspaceId));
    const demoAdmin = admins.find(u => u.role === "admin");
    if (!demoAdmin) throw new Error("Aucun administrateur dans l'espace test.");
    await db.update(s.users).set({ login: COACH_LOGIN, name: "Coach Yirou (Test)", passwordHash: hashPassword(COACH_PASSWORD) }).where(eq(s.users.id, demoAdmin.id));
  }

  const members = await db.select().from(s.members).where(eq(s.members.workspaceId, workspaceId));
  const member1 = members.find(m => m.code === "YTF-0001") ?? members[0];
  const member2 = members.find(m => m.code === "YTF-0002") ?? members[1];
  if (!member1 || !member2) throw new Error("Membres de démonstration introuvables.");

  async function upsertMemberUser(login: string, name: string, memberId: string, password: string) {
    const [row] = await db.select().from(s.users).where(eq(s.users.login, login)).limit(1);
    if (row) {
      await db.update(s.users).set({ workspaceId, memberId, role: "member", name, passwordHash: hashPassword(password) }).where(eq(s.users.id, row.id));
      return;
    }
    const candidates = await db.select().from(s.users).where(eq(s.users.workspaceId, workspaceId));
    const reusable = candidates.find(u => u.role === "member" && !u.passwordHash);
    if (reusable) {
      await db.update(s.users).set({ login, memberId, name, passwordHash: hashPassword(password) }).where(eq(s.users.id, reusable.id));
    } else {
      await db.insert(s.users).values({ workspaceId, memberId, role: "member", name, login, passwordHash: hashPassword(password) });
    }
  }

  await upsertMemberUser(MEMBER1_LOGIN, member1.name, member1.id, MEMBER1_PASSWORD);
  await upsertMemberUser(MEMBER2_LOGIN, member2.name, member2.id, MEMBER2_PASSWORD);

  // Évite un blocage par la limitation des tentatives lors des essais.
  await db.delete(s.loginAttempts);

  const counts = await db.select({ members: s.members.id }).from(s.members).where(eq(s.members.workspaceId, workspaceId));
  console.log("Comptes test prêts :");
  console.log("-", COACH_LOGIN, "(coach / admin)");
  console.log("-", MEMBER1_LOGIN, `(${member1.name} / ${member1.code})`);
  console.log("-", MEMBER2_LOGIN, `(${member2.name} / ${member2.code})`);
  console.log(`Membres dans l'espace test : ${counts.length}`);
  console.log("Mots de passe : ceux définis dans .env (TEST_*_PASSWORD).");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await pool.end(); });
