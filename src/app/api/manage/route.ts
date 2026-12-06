import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { and, eq, ne, gt, lte, gte, desc, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import * as s from "@/db/schema";
import { currentUser, createSession, logout, hashPassword, verifyPassword, digest, rateLimit, clearRateLimit, clientIp } from "@/lib/auth";
import { demoEnabled } from "@/lib/env";
import { createDemo } from "@/lib/demo";
import { getSnapshot } from "@/lib/data";
import { DEFAULT_PLANS, dayStart, dayKey, addDuration, csvCell, normalizeLogin } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const uuid = z.string().uuid();
const ok = (data: unknown = { ok: true }) => NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
class ApiError extends Error { constructor(message: string, public status = 400) { super(message); } }
function failure(error: unknown) {
  if (error instanceof z.ZodError) return NextResponse.json({ error: "Vérifiez les champs du formulaire.", details: error.issues.map(i => `${i.path.join(".")} : ${i.message}`) }, { status: 400 });
  if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof Error && error.message.startsWith("Trop de tentatives")) return NextResponse.json({ error: error.message }, { status: 429 });
  console.error("[YTF API]", error);
  return NextResponse.json({ error: "L’opération n’a pas pu être enregistrée. Veuillez réessayer." }, { status: 500 });
}
export async function GET(request: NextRequest) {
  try {
    const action = request.nextUrl.searchParams.get("action");
    const auth = await currentUser(); if (!auth) throw new ApiError("Connectez-vous pour continuer.", 401);
    if (action === "data") return ok(await getSnapshot(auth));
    if (action === "export") {
      const data = await getSnapshot(auth);
      const rows = [["Référence", "Membre", "Formule", "Montant XOF", "Moyen", "Statut", "Date", "Motif d’annulation"], ...data.payments.map(p => [p.reference, data.members.find(m => m.id === p.memberId)?.name, p.planName, p.amount, p.method === "cash" ? "Espèces" : "Mobile Money", p.status, p.createdAt.toISOString(), p.cancellationReason])];
      return new Response("\uFEFF" + rows.map(r => r.map(csvCell).join(";")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="yirou-encaissements.csv"', "Cache-Control": "private, no-store" } });
    }
    throw new ApiError("Ressource introuvable.", 404);
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-yirou") !== "1") throw new ApiError("Requête non autorisée.", 403);
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (origin && new URL(origin).host !== host && new URL(origin).host !== new URL(request.url).host) throw new ApiError("Origine non autorisée.", 403);
    const action = request.nextUrl.searchParams.get("action");
    const body = await request.json().catch(() => ({}));
    if (action === "logout") { await logout(); return ok(); }
    if (action === "demo") {
      if (!demoEnabled()) throw new ApiError("Le mode démonstration est désactivé.", 403);
      const existing = await currentUser(); if (existing) return ok(await getSnapshot(existing));
      await rateLimit("demo:" + clientIp(request), 20);
      await createSession(await createDemo(), request); return ok({ ok: true });
    }
    if (action === "login") {
      const input = z.object({ login: z.string().min(3).max(200), password: z.string().min(1).max(200) }).parse(body);
      const ip = clientIp(request);
      const loginKey = normalizeLogin(input.login);
      // Trois garde-fous : par adresse IP, par couple compte + IP (un inconnu ne peut pas bloquer le vrai propriétaire),
      // et un plafond large par compte contre les attaques réparties sur beaucoup d'adresses.
      await rateLimit("login:" + ip, 30);
      await rateLimit("login-pair:" + loginKey + "|" + ip, 8);
      await rateLimit("login-account:" + loginKey, 80);
      const [user] = await db.select().from(s.users).where(eq(s.users.login, loginKey)).limit(1);
      if (!user?.passwordHash || !verifyPassword(input.password, user.passwordHash)) throw new ApiError("Identifiant ou mot de passe incorrect.", 401);
      await clearRateLimit("login-pair:" + loginKey + "|" + ip);
      await createSession(user.id, request); return ok();
    }
    if (action === "setup") {
      const input = z.object({ name: z.string().min(2).max(100), login: z.string().email(), password: z.string().min(12).max(200), setupToken: z.string().min(1) }).parse(body);
      if (!process.env.SETUP_TOKEN || digest(input.setupToken) !== digest(process.env.SETUP_TOKEN)) throw new ApiError("La clé de configuration du serveur est requise.", 403);
      const id = await db.transaction(async tx => {
        await tx.execute(sql`select pg_advisory_xact_lock(7251901)`);
        const existing = await tx.select().from(s.workspaces).where(eq(s.workspaces.demo, false)).limit(1);
        if (existing.length) throw new ApiError("La salle possède déjà un compte administrateur.", 409);
        const [workspace] = await tx.insert(s.workspaces).values({ name: "Yirou Très Fort", demo: false }).returning();
        const [user] = await tx.insert(s.users).values({ workspaceId: workspace.id, name: input.name, login: input.login.toLowerCase(), passwordHash: hashPassword(input.password), role: "admin" }).returning();
        await tx.insert(s.plans).values(DEFAULT_PLANS.map(p => ({ ...p, workspaceId: workspace.id })));
        await tx.insert(s.audit).values({ workspaceId: workspace.id, actorId: user.id, action: "workspace.created" });
        return user.id;
      });
      await createSession(id, request); return ok();
    }
    if (action === "activate") {
      const input = z.object({ token: z.string().min(20).max(200), login: z.string().email().optional(), password: z.string().min(12).max(200) }).parse(body);
      await rateLimit("activation:" + clientIp(request), 20);
      const userId = await db.transaction(async tx => {
        const [member] = await tx.select().from(s.members).where(and(eq(s.members.activationHash, digest(input.token)), gt(s.members.activationExpires, new Date()))).for("update");
        if (!member) throw new ApiError("Lien d’activation invalide ou expiré.", 400);
        const [accountUser] = await tx.select().from(s.users).where(and(eq(s.users.memberId, member.id), eq(s.users.workspaceId, member.workspaceId))).limit(1);
        if (accountUser) {
          // Réinitialisation d'accès : le membre a déjà un compte, il choisit seulement un nouveau mot de passe.
          await tx.update(s.users).set({ passwordHash: hashPassword(input.password) }).where(eq(s.users.id, accountUser.id));
          await tx.delete(s.sessions).where(eq(s.sessions.userId, accountUser.id));
          await tx.update(s.members).set({ activationHash: null, activationExpires: null }).where(eq(s.members.id, member.id));
          await tx.insert(s.audit).values({ workspaceId: member.workspaceId, actorId: accountUser.id, action: "member.access.reset.completed", targetId: member.id });
          return accountUser.id;
        }
        const login = input.login ? normalizeLogin(input.login) : normalizeLogin(member.phone);
        if (!login.includes("@") && !/^\d{8,15}$/.test(login)) throw new ApiError("Le numéro de téléphone de ce dossier est invalide. Demandez à votre coach de le corriger.", 400);
        const existing = await tx.select().from(s.users).where(eq(s.users.login, login));
        if (existing.length) throw new ApiError("Cet identifiant est déjà utilisé par un autre compte. Parlez-en à votre coach.", 409);
        const [user] = await tx.insert(s.users).values({ workspaceId: member.workspaceId, memberId: member.id, name: member.name, role: "member", login, passwordHash: hashPassword(input.password) }).returning();
        await tx.update(s.members).set({ activationHash: null, activationExpires: null }).where(eq(s.members.id, member.id));
        return user.id;
      });
      await createSession(userId, request); return ok();
    }
    const auth = await currentUser(); if (!auth) throw new ApiError("Votre session a expiré. Reconnectez-vous.", 401);
    const wid = auth.workspace.id;
    if (action === "demo-role" && auth.workspace.demo) {
      const role = z.enum(["member", "admin"]).parse(body.role);
      const [user] = await db.select().from(s.users).where(and(eq(s.users.workspaceId, wid), eq(s.users.role, role))).limit(1);
      if (!user) throw new ApiError("Compte de démonstration introuvable.", 404);
      await createSession(user.id, request); return ok();
    }
    if (auth.user.role !== "admin") throw new ApiError("Cette action est réservée au coach.", 403);
    const log = async (name: string, targetId?: string) => db.insert(s.audit).values({ workspaceId: wid, actorId: auth.user.id, action: name, targetId });
    const imageData = z.string().max(300000).regex(/^data:image\/(jpeg|png|webp);base64,/);
    if (action === "profile") {
      const input = z.object({ name: z.string().trim().min(2).max(100), login: z.string().trim().min(3).max(200), photo: imageData.nullable().optional() }).parse(body);
      const login = normalizeLogin(input.login);
      const validEmail = login.includes("@") && z.string().email().safeParse(login).success;
      if (!validEmail && !/^\d{8,15}$/.test(login)) throw new ApiError("Saisissez un numéro de téléphone ou une adresse e-mail valide.");
      const [taken] = await db.select({ id: s.users.id }).from(s.users).where(and(eq(s.users.login, login), ne(s.users.id, auth.user.id))).limit(1);
      if (taken) throw new ApiError("Cet identifiant est déjà utilisé par un autre compte.", 409);
      await db.update(s.users).set({ name: input.name, login, ...(input.photo !== undefined ? { photo: input.photo } : {}) }).where(eq(s.users.id, auth.user.id));
      await log("profile.updated", auth.user.id); return ok();
    }
    if (action === "change-password") {
      const input = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(12, "Le nouveau mot de passe doit faire au moins 12 caractères.").max(200) }).parse(body);
      await rateLimit("password:" + auth.user.id, 8);
      if (!auth.user.passwordHash) throw new ApiError("Ce compte n’a pas de mot de passe modifiable (mode démonstration).");
      if (!verifyPassword(input.currentPassword, auth.user.passwordHash)) throw new ApiError("Le mot de passe actuel est incorrect.");
      if (input.newPassword === input.currentPassword) throw new ApiError("Le nouveau mot de passe doit être différent de l’actuel.");
      await db.update(s.users).set({ passwordHash: hashPassword(input.newPassword) }).where(eq(s.users.id, auth.user.id));
      // Les autres appareils connectés sont déconnectés ; la session en cours reste ouverte.
      const token = (await cookies()).get("ytf-session")?.value;
      await db.delete(s.sessions).where(and(eq(s.sessions.userId, auth.user.id), token ? ne(s.sessions.tokenHash, digest(token)) : undefined));
      await log("password.changed", auth.user.id); return ok();
    }
    if (action === "workspace") {
      const input = z.object({
        name: z.string().trim().min(2).max(100),
        phone: z.string().trim().regex(/^[+\d\s()-]{8,24}$/, "Numéro de téléphone invalide.").or(z.literal("")).nullable().optional(),
        address: z.string().trim().max(200).nullable().optional(),
        logo: imageData.nullable().optional(),
      }).parse(body);
      await db.update(s.workspaces).set({ name: input.name, phone: input.phone || null, address: input.address || null, ...(input.logo !== undefined ? { logo: input.logo } : {}) }).where(eq(s.workspaces.id, wid));
      await log("workspace.updated"); return ok();
    }
    if (action === "members") {
      const input = z.object({ id: uuid.optional(), name: z.string().trim().min(2).max(100), phone: z.string().regex(/^[+\d\s()-]{8,24}$/), birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !Number.isNaN(new Date(v).getTime()) && new Date(v).toISOString().slice(0,10) === v && v <= dayKey(), "Date de naissance invalide").nullable().optional(), goal: z.string().max(1000).nullable().optional(), notesPrivate: z.string().max(2000).nullable().optional(), status: z.enum(["active", "inactive"]).default("active"), photo: z.string().max(300000).regex(/^data:image\/(jpeg|png|webp);base64,/).optional() }).parse(body);
      const { id, ...values } = input;
      if (id) {
        const [row] = await db.update(s.members).set(values).where(and(eq(s.members.id, id), eq(s.members.workspaceId, wid))).returning();
        if (!row) throw new ApiError("Membre introuvable.", 404); await log("member.updated", id); return ok({ id });
      }
      const [row] = await db.insert(s.members).values({ ...values, workspaceId: wid, code: "YTF-" + randomBytes(4).toString("hex").toUpperCase() }).returning();
      await log("member.created", row.id); return ok({ id: row.id });
    }
    if (action === "activation") {
      const memberId = uuid.parse(body.memberId);
      const existing = await db.select().from(s.users).where(and(eq(s.users.workspaceId, wid), eq(s.users.memberId, memberId)));
      if (existing.length) throw new ApiError("Ce membre dispose déjà d’un compte activé.", 409);
      const token = randomBytes(32).toString("base64url");
      const [member] = await db.update(s.members).set({ activationHash: digest(token), activationExpires: new Date(Date.now() + 48 * 3600000) }).where(and(eq(s.members.id, memberId), eq(s.members.workspaceId, wid))).returning();
      if (!member) throw new ApiError("Membre introuvable.", 404);
      await log("member.activation.created", memberId);
      return ok({ url: `${origin ?? new URL(request.url).origin}/?activate=${token}` });
    }
    if (action === "reset-access") {
      const memberId = uuid.parse(body.memberId);
      const [account] = await db.select().from(s.users).where(and(eq(s.users.workspaceId, wid), eq(s.users.memberId, memberId))).limit(1);
      if (!account) throw new ApiError("Ce membre n’a pas encore de compte. Utilisez « Activer son espace client ».", 409);
      const token = randomBytes(32).toString("base64url");
      await db.update(s.members).set({ activationHash: digest(token), activationExpires: new Date(Date.now() + 48 * 3600000) }).where(and(eq(s.members.id, memberId), eq(s.members.workspaceId, wid)));
      await log("member.access.reset.created", memberId);
      return ok({ url: `${origin ?? new URL(request.url).origin}/?activate=${token}` });
    }
    if (action === "payments") {
      const input = z.object({ operationId: uuid, memberId: uuid, planId: uuid, method: z.enum(["cash", "mobile"]), confirmed: z.literal(true), externalReference: z.string().max(100).optional() }).parse(body);
      if (!auth.workspace.paymentMethods.includes(input.method)) throw new ApiError("Ce moyen de paiement est désactivé dans les paramètres de la salle.");
      if (input.method === "mobile" && !input.externalReference?.trim()) throw new ApiError("Saisissez la référence Mobile Money après vérification du transfert.");
      const result = await db.transaction(async tx => {
        const [member] = await tx.select().from(s.members).where(and(eq(s.members.id, input.memberId), eq(s.members.workspaceId, wid))).for("update");
        if (!member || member.status !== "active") throw new ApiError("Ce dossier est introuvable ou désactivé.");
        const [duplicate] = await tx.select().from(s.payments).where(eq(s.payments.id, input.operationId));
        if (duplicate) { if (duplicate.workspaceId !== wid || duplicate.memberId !== input.memberId) throw new ApiError("Opération invalide.", 409); return { id: duplicate.id, duplicate: true }; }
        const [plan] = await tx.select().from(s.plans).where(and(eq(s.plans.id, input.planId), eq(s.plans.workspaceId, wid)));
        if (!plan) throw new ApiError("Formule introuvable.");
        const now = new Date();
        if (plan.unit === "session") {
          const [recent] = await tx.select().from(s.visits).where(and(eq(s.visits.memberId, member.id), eq(s.visits.status, "confirmed"), gt(s.visits.occurredAt, new Date(Date.now() - 15 * 60000))));
          if (recent) throw new ApiError("Une entrée est déjà enregistrée depuis moins de 15 minutes.", 409);
        }
        const [payment] = await tx.insert(s.payments).values({ id: input.operationId, workspaceId: wid, memberId: member.id, planId: plan.id, planName: plan.name, amount: plan.price, method: input.method, externalReference: input.externalReference ?? null, reference: "YTF-" + now.getFullYear() + "-" + randomBytes(5).toString("hex").toUpperCase(), status: "confirmed" }).returning();
        if (plan.unit === "session") {
          await tx.insert(s.visits).values({ id: crypto.randomUUID(), workspaceId: wid, memberId: member.id, paymentId: payment.id, treadmill: plan.treadmill });
        } else {
          const [last] = await tx.select().from(s.subscriptions).where(and(eq(s.subscriptions.memberId, member.id), eq(s.subscriptions.status, "active"), gt(s.subscriptions.endsAt, now))).orderBy(desc(s.subscriptions.endsAt)).limit(1);
          const start = last ? last.endsAt : dayStart(now);
          await tx.insert(s.subscriptions).values({ workspaceId: wid, memberId: member.id, paymentId: payment.id, planId: plan.id, planName: plan.name, startsAt: start, endsAt: addDuration(start, plan.duration, plan.unit) });
        }
        await tx.insert(s.audit).values({ workspaceId: wid, actorId: auth.user.id, action: "payment.confirmed", targetId: payment.id, details: { amount: plan.price, manualConfirmation: true } });
        return { id: payment.id };
      }); return ok(result);
    }
    if (action === "cancel-payment") {
      const input = z.object({ id: uuid, reason: z.string().trim().min(5).max(500) }).parse(body);
      await db.transaction(async tx => {
        const [payment] = await tx.update(s.payments).set({ status: "cancelled", cancellationReason: input.reason }).where(and(eq(s.payments.id, input.id), eq(s.payments.workspaceId, wid), eq(s.payments.status, "confirmed"))).returning();
        if (!payment) throw new ApiError("Paiement introuvable ou déjà annulé.", 409);
        await tx.update(s.subscriptions).set({ status: "cancelled" }).where(eq(s.subscriptions.paymentId, payment.id));
        await tx.update(s.visits).set({ status: "cancelled" }).where(eq(s.visits.paymentId, payment.id));
        await tx.insert(s.audit).values({ workspaceId: wid, actorId: auth.user.id, action: "payment.cancelled", targetId: payment.id, details: { reason: input.reason } });
      }); return ok();
    }
    if (action === "visits") {
      const input = z.object({ operationId: uuid, memberId: uuid, occurredAt: z.string().datetime().optional() }).parse(body);
      const at = input.occurredAt ? new Date(input.occurredAt) : new Date();
      if (Date.now() - at.getTime() > 86400000 || at.getTime() > Date.now() + 300000) throw new ApiError("Présence trop ancienne ou horloge incorrecte. Vérification manuelle nécessaire.", 409);
      await db.transaction(async tx => {
        const [member] = await tx.select().from(s.members).where(and(eq(s.members.id, input.memberId), eq(s.members.workspaceId, wid))).for("update");
        if (!member || member.status !== "active") throw new ApiError("Ce membre est introuvable ou désactivé.");
        const [existing] = await tx.select().from(s.visits).where(eq(s.visits.id, input.operationId));
        if (existing) { if (existing.workspaceId !== wid || existing.memberId !== member.id) throw new ApiError("Opération invalide.", 409); return; }
        const [sub] = await tx.select().from(s.subscriptions).where(and(eq(s.subscriptions.memberId, member.id), eq(s.subscriptions.status, "active"), lte(s.subscriptions.startsAt, at), gt(s.subscriptions.endsAt, at))).limit(1);
        if (!sub) throw new ApiError("Aucun abonnement valide. Enregistrez d’abord une séance payante.", 409);
        const [recent] = await tx.select().from(s.visits).where(and(eq(s.visits.memberId, member.id), eq(s.visits.status, "confirmed"), gte(s.visits.occurredAt, new Date(at.getTime() - 15 * 60000)), lte(s.visits.occurredAt, new Date(at.getTime() + 15 * 60000)))).limit(1);
        if (recent) throw new ApiError("Une présence est déjà enregistrée à cette heure.", 409);
        await tx.insert(s.visits).values({ id: input.operationId, workspaceId: wid, memberId: member.id, treadmill: true, occurredAt: at });
        await tx.insert(s.audit).values({ workspaceId: wid, actorId: auth.user.id, action: "visit.recorded", targetId: input.operationId, details: { offline: Boolean(input.occurredAt) } });
      }); return ok();
    }
    if (action === "equipment") {
      const { id, ...values } = z.object({ id: uuid.optional(), name: z.string().min(2).max(100), category: z.string().min(2).max(100), status: z.enum(["available", "maintenance", "unavailable"]), note: z.string().max(500).nullable().optional() }).parse(body);
      if (id) { const rows = await db.update(s.equipment).set({ ...values, updatedAt: new Date() }).where(and(eq(s.equipment.id, id), eq(s.equipment.workspaceId, wid))).returning(); if (!rows.length) throw new ApiError("Équipement introuvable.", 404); }
      else await db.insert(s.equipment).values({ ...values, workspaceId: wid });
      await log("equipment.updated", id); return ok();
    }
    if (action === "progress") {
      const input = z.object({ memberId: uuid, weight: z.string().refine(v => v === "" || (Number(v) >= 20 && Number(v) <= 400)).optional(), performance: z.string().max(1000).optional(), observation: z.string().max(2000).optional(), consent: z.boolean() }).parse(body);
      if (input.weight && !input.consent) throw new ApiError("L’accord du membre est nécessaire pour enregistrer son poids.");
      const [member] = await db.select().from(s.members).where(and(eq(s.members.id, input.memberId), eq(s.members.workspaceId, wid)));
      if (!member) throw new ApiError("Membre introuvable.", 404);
      await db.insert(s.progress).values({ ...input, weight: input.weight || null, workspaceId: wid }); await log("progress.created", member.id); return ok();
    }
    if (action === "expenses") {
      const input = z.object({ label: z.string().min(2).max(150), amount: z.number().int().positive().max(100000000) }).parse(body);
      await db.insert(s.expenses).values({ ...input, workspaceId: wid }); await log("expense.created"); return ok();
    }
    if (action === "messages") {
      const input = z.object({ memberId: uuid.nullable().optional(), text: z.string().trim().min(3).max(2000) }).parse(body);
      if (input.memberId) { const [member] = await db.select().from(s.members).where(and(eq(s.members.id, input.memberId), eq(s.members.workspaceId, wid))); if (!member) throw new ApiError("Membre introuvable.", 404); }
      await db.insert(s.messages).values({ ...input, workspaceId: wid }); await log("message.published"); return ok();
    }
    if (action === "payment-settings") {
      const input = z.object({ methods: z.array(z.enum(["cash", "mobile"])).min(1).max(2) }).parse(body);
      await db.update(s.workspaces).set({ paymentMethods: [...new Set(input.methods)] }).where(eq(s.workspaces.id, wid));
      await log("payment.methods.updated"); return ok();
    }
    if (action === "plans") {
      const input = z.object({ id: uuid, price: z.number().int().min(0).max(10000000) }).parse(body);
      const rows = await db.update(s.plans).set({ price: input.price }).where(and(eq(s.plans.id, input.id), eq(s.plans.workspaceId, wid))).returning();
      if (!rows.length) throw new ApiError("Formule introuvable.", 404);
      await log("plan.price.updated", input.id); return ok();
    }
    throw new ApiError("Action introuvable.", 404);
  } catch (error) { return failure(error); }
}
