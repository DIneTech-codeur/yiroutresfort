import "dotenv/config";
import { db, pool } from "../src/db";
import { members, users, workspaces, loginAttempts } from "../src/db/schema";
import { eq, and } from "drizzle-orm";
import { hashPassword } from "../src/lib/auth";

/**
 * Crée deux comptes MEMBRE de démonstration pour vérifier les états d'abonnement :
 *  - bientot@yirou.test -> abonnement qui expire sous 3 jours (état « orange »)
 *  - expire@yirou.test   -> abonnement déjà expiré (état « rouge »)
 * Les mots de passe viennent obligatoirement de l'environnement (.env) :
 * Aucun mot de passe n'est écrit en dur dans le code livré.
 */
async function main() {
  const passwordSoon = process.env.TEST_BIENTOT_PASSWORD;
  const passwordExpired = process.env.TEST_EXPIRE_PASSWORD;
  for (const [label, value] of [
    ["TEST_BIENTOT_PASSWORD", passwordSoon],
    ["TEST_EXPIRE_PASSWORD", passwordExpired],
  ] as const) {
    if (!value || value.length < 12) {
      throw new Error(`${label} doit être défini (12 caractères minimum) dans .env`);
    }
  }

  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.name, "Yirou Très Fort - Test Public"))
    .limit(1);
  if (!ws) {
    throw new Error('Espace de démonstration introuvable. Lancez d\'abord scripts/seed-public-test.ts');
  }
  const wid = ws.id;

  const targets = [
    { code: "YTF-0010", login: "bientot@yirou.test", password: passwordSoon! },
    { code: "YTF-0097", login: "expire@yirou.test", password: passwordExpired! },
  ];

  for (const t of targets) {
    const [m] = await db
      .select()
      .from(members)
      .where(and(eq(members.workspaceId, wid), eq(members.code, t.code)))
      .limit(1);
    if (!m) {
      console.warn(`Membre ${t.code} introuvable dans l'espace de démonstration, ignoré.`);
      continue;
    }
    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.login, t.login))
      .limit(1);
    if (existing) {
      await db
        .update(users)
        .set({ workspaceId: wid, memberId: m.id, role: "member", name: m.name, passwordHash: hashPassword(t.password) })
        .where(eq(users.id, existing.id));
    } else {
      await db.insert(users).values({
        workspaceId: wid,
        memberId: m.id,
        role: "member",
        name: m.name,
        login: t.login,
        passwordHash: hashPassword(t.password),
      });
    }
    console.log(`OK ${t.login} -> ${m.name} (${m.code})`);
  }
  await db.delete(loginAttempts);
  await pool.end();
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
