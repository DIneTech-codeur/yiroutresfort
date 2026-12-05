import { randomUUID } from "node:crypto";
import { db } from "@/db";
import * as s from "@/db/schema";
import { DEFAULT_PLANS, addDuration, dayStart } from "./domain";

export async function createDemo() {
  const workspaceId = randomUUID(); const adminId = randomUUID(); const now = new Date(); const today = dayStart(now);
  const first = ["Koffi", "Grâce", "Sèdjro", "Marie", "Emmanuel", "Ruth", "David", "Aïcha", "Arnaud", "Estelle", "Joël", "Nadège", "Brice", "Chantal", "Marius", "Félicité"];
  const last = ["Agossou", "Dossou", "Hounkpatin", "Adé", "Akakpo", "Ahouandjinou", "Soglo", "Koudjo"];
  const planRows = DEFAULT_PLANS.map(p => ({ ...p, id: randomUUID(), workspaceId }));
  const memberRows = Array.from({ length: 128 }, (_, i) => ({
    id: randomUUID(), workspaceId, code: `YTF-${String(i + 1).padStart(4, "0")}`,
    name: `${first[i % 16]} ${last[(Math.floor(i / 16) + i) % 8]}`, phone: `+229 01 00 ${String(i).padStart(2, "0")} 00 00`,
    photo: i < 6 ? `/images/avatar-${i + 1}.jpg` : null, status: "active",
    joinedAt: new Date(today.getTime() - (i < 8 ? i % 6 : 85 + i) * 86400000 + 9 * 3600000),
    goal: i === 0 ? "Gagner en force et retrouver une routine régulière." : null,
    notesPrivate: i === 0 ? "Note privée de démonstration : encourager la régularité. Non visible par le membre." : null,
  }));
  const paymentRows: (typeof s.payments.$inferInsert)[] = [];
  const subRows: (typeof s.subscriptions.$inferInsert)[] = [];
  const visitRows: (typeof s.visits.$inferInsert)[] = [];
  let count = 1;
  for (let i = 0; i < 114; i++) {
    const member = memberRows[i]; const plan = planRows[2 + i % 3];
    const duration = plan.unit === "month" ? 30 : plan.duration;
    const age = i < 8 ? i % 6 : i < 18 ? duration - (i % 3 + 1) : i < 96 ? (i * 3) % Math.max(1, duration - 4) : duration + 3 + i % 8;
    let start = new Date(today.getTime() - age * 86400000);
    for (let cycle = 0; cycle < (i < 8 ? 1 : 4); cycle++) {
      const paymentId = randomUUID();
      paymentRows.push({ id: paymentId, workspaceId, memberId: member.id, planId: plan.id, planName: plan.name, amount: plan.price, method: i % 3 === 0 ? "mobile" : "cash", reference: `DEMO-${workspaceId.slice(0,8)}-${String(count++).padStart(4,"0")}`, externalReference: i % 3 === 0 ? `SIMULATION-${i}-${cycle}` : null, createdAt: new Date(start.getTime() + (8 + i % 11) * 3600000), status: "confirmed" });
      subRows.push({ id: randomUUID(), workspaceId, memberId: member.id, paymentId, planId: plan.id, planName: plan.name, startsAt: start, endsAt: addDuration(start, plan.duration, plan.unit), status: "active" });
      start = new Date(start.getTime() - duration * 86400000);
    }
    if (i < 96) {
      for (let d = 0; d < 8; d++) {
        if (d === 0 && i >= 26) continue;
        if (i < 8 && d > i % 6) continue;
        const at = new Date(today.getTime() - d * 86400000 + (6 + i % 5) * 3600000 + i % 60 * 60000);
        if (at > now) at.setTime(now.getTime() - (i + 1) * 60000);
        visitRows.push({ id: randomUUID(), workspaceId, memberId: member.id, treadmill: true, occurredAt: at });
      }
    }
  }
  for (let i = 114; i < 128; i++) {
    const plan = planRows[i % 2]; const paymentId = randomUUID();
    const at = new Date(today.getTime() - (i % 5) * 86400000 + 7 * 3600000);
    if (at > now) at.setTime(now.getTime() - 600000);
    paymentRows.push({ id: paymentId, workspaceId, memberId: memberRows[i].id, planId: plan.id, planName: plan.name, amount: plan.price, method: "cash", reference: `DEMO-${workspaceId.slice(0,8)}-${String(count++).padStart(4,"0")}`, status: "confirmed", createdAt: at });
    visitRows.push({ id: randomUUID(), workspaceId, memberId: memberRows[i].id, paymentId, treadmill: plan.treadmill, occurredAt: at });
  }
  await db.transaction(async tx => {
    await tx.insert(s.workspaces).values({ id: workspaceId, demo: true, name: "Yirou Très Fort" });
    await tx.insert(s.plans).values(planRows);
    await tx.insert(s.members).values(memberRows);
    await tx.insert(s.users).values([
      { id: adminId, workspaceId, role: "admin", name: "Coach Yirou", login: `demo-coach-${workspaceId}` },
      { id: randomUUID(), workspaceId, memberId: memberRows[0].id, role: "member", name: memberRows[0].name, login: `demo-membre-${workspaceId}` },
    ]);
    await tx.insert(s.payments).values(paymentRows);
    await tx.insert(s.subscriptions).values(subRows);
    await tx.insert(s.visits).values(visitRows);
    await tx.insert(s.equipment).values([
      { workspaceId, name: "Tapis roulant · 01", category: "Cardio", status: "available" },
      { workspaceId, name: "Tapis roulant · 02", category: "Cardio", status: "maintenance", note: "Contrôle de la courroie avant remise en service." },
      { workspaceId, name: "Banc de développé couché", category: "Musculation", status: "available" },
      { workspaceId, name: "Presse à cuisses", category: "Musculation", status: "available" },
      { workspaceId, name: "Haltères & kettlebells", category: "Poids libres", status: "available" },
      { workspaceId, name: "Vélo elliptique", category: "Cardio", status: "unavailable", note: "Réparation du pédalier à prévoir." },
      { workspaceId, name: "Tapis de sol", category: "Fitness", status: "available" },
      { workspaceId, name: "Station de tirage", category: "Musculation", status: "available" },
    ]);
    await tx.insert(s.messages).values({ workspaceId, text: "Bienvenue dans la communauté Yirou Très Fort ! La régularité fait la différence. On se retrouve à la salle 💪" });
    await tx.insert(s.progress).values([
      { workspaceId, memberId: memberRows[0].id, weight: "78", performance: "Squat : 3 séries de 10 à 40 kg", observation: "Première mesure fictive, pour explorer le suivi sportif.", consent: true, createdAt: new Date(today.getTime() - 14 * 86400000) },
      { workspaceId, memberId: memberRows[0].id, weight: "77.2", performance: "Squat : 3 séries de 10 à 45 kg", observation: "Belle progression, maintenir la régularité.", consent: true },
    ]);
    await tx.insert(s.audit).values({ workspaceId, actorId: adminId, action: "demo.created", details: { fictional: true } });
  });
  return adminId;
}
