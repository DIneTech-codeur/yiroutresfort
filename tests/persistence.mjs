import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const profile = await mkdtemp(join(tmpdir(), "ytf-persistence-"));
let context;
let checks = 0;
const check = (value, label) => { assert(value, label); checks++; console.log("✓", label); };

try {
  context = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1280, height: 900 } });
  let page = context.pages()[0];
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Bonjour, Coach 👋" }).waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: /Tester l’espace client/ }).click();
  await page.getByRole("heading", { name: /Bonjour, Koffi/ }).waitFor({ timeout: 30000 });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });

  await page.route("**/api/health*", route => route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }));
  check(await page.evaluate(() => navigator.onLine), "Le navigateur se déclare en ligne pendant la panne simulée");
  await page.getByRole("button", { name: "Actualiser mes informations" }).click();
  await page.locator(".mc-conn-off").waitFor({ timeout: 15000 });
  check(true, "Serveur indisponible détecté malgré navigator.onLine=true");

  await page.unroute("**/api/health*");
  await page.getByRole("button", { name: "Réessayer la connexion" }).click();
  await page.locator(".mc-conn-ok").waitFor({ timeout: 15000 });
  check(true, "Synchronisation manuelle rétablie dès le retour du serveur");

  await context.close();
  context = undefined;

  context = await chromium.launchPersistentContext(profile, { headless: true, offline: true, viewport: { width: 390, height: 844 } });
  page = context.pages()[0];
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /Bonjour, Koffi/ }).waitFor({ timeout: 30000 });
  check(true, "Après fermeture complète du navigateur, l’espace client s’ouvre sans réseau");
  check(!(await page.evaluate(() => navigator.onLine)), "Deuxième session navigateur réellement hors ligne");

  const local = await page.evaluate(() => new Promise((resolve, reject) => {
    const q = indexedDB.open("yirou-private-v1", 1);
    q.onsuccess = () => {
      const db = q.result;
      const r = db.transaction("private").objectStore("private").get("snapshot");
      r.onsuccess = () => {
        resolve({ role: r.result.user.role, count: r.result.members.length, privateNotes: "notesPrivate" in r.result.members[0] });
        db.close();
      };
      r.onerror = () => reject(r.error);
    };
    q.onerror = () => reject(q.error);
  }));
  check(local.role === "member" && local.count === 1 && !local.privateNotes, "Instantané persistant strictement limité au client connecté");

  await page.getByRole("navigation", { name: "Mon espace" }).getByRole("button", { name: "Profil" }).click();
  await page.getByRole("heading", { name: "Mon profil" }).waitFor();
  check((await page.locator("main").innerText()).includes("YTF-0001"), "Carte QR et profil accessibles après redémarrage hors ligne");
  console.log(`\n${checks} contrôles de persistance réussis.`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (context) await context.close();
  await rm(profile, { recursive: true, force: true });
}
