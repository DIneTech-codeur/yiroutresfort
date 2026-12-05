import { randomBytes, createHash, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessions, users, workspaces, loginAttempts } from "@/db/schema";
import { eq, and, gt, sql } from "drizzle-orm";
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export function hashPassword(password: string) { const salt = randomBytes(16).toString("hex"); return salt + ":" + scryptSync(password, salt, 64).toString("hex"); }
export function verifyPassword(password: string, hash: string) { const [salt, key] = hash.split(":"); if (!salt || !key) return false; const given = scryptSync(password, salt, 64); const expected = Buffer.from(key, "hex"); return expected.length === given.length && timingSafeEqual(given, expected); }
export async function currentUser() {
  const token = (await cookies()).get("ytf-session")?.value;
  if (!token) return null;
  const [row] = await db.select({ user: users, workspace: workspaces }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).innerJoin(workspaces, eq(workspaces.id, users.workspaceId)).where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  return row ?? null;
}
export async function createSession(userId: string, request: Request) {
  const jar = await cookies(); const old = jar.get("ytf-session")?.value;
  if (old) await db.delete(sessions).where(eq(sessions.tokenHash, digest(old)));
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({ tokenHash: digest(token), userId, expiresAt: new Date(Date.now() + 30 * 86400000) });
  jar.set("ytf-session", token, { httpOnly: true, sameSite: "lax", secure: new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https", path: "/", maxAge: 30 * 86400 });
}
export async function logout() { const jar = await cookies(); const token = jar.get("ytf-session")?.value; if (token) await db.delete(sessions).where(eq(sessions.tokenHash, digest(token))); jar.delete("ytf-session"); }
export function clientIp(request: Request) {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}
export async function clearRateLimit(key: string) { await db.delete(loginAttempts).where(eq(loginAttempts.key, digest(key))); }
export async function rateLimit(key: string, limit = 8) {
  const hash = digest(key); const now = new Date();
  const [row] = await db.insert(loginAttempts).values({ key: hash, resetAt: new Date(Date.now() + 15 * 60000) }).onConflictDoUpdate({ target: loginAttempts.key, set: {
    count: sql`case when ${loginAttempts.resetAt} < ${now} then 1 else ${loginAttempts.count} + 1 end`,
    resetAt: sql`case when ${loginAttempts.resetAt} < ${now} then ${new Date(Date.now() + 15 * 60000)} else ${loginAttempts.resetAt} end`,
  }}).returning();
  if (row.count > limit) throw new Error("Trop de tentatives. Réessayez dans 15 minutes.");
}
