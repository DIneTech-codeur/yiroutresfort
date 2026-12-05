import { chromium, firefox } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const type = process.env.TEST_BROWSER === "firefox" ? firefox : chromium;
const browser = await type.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
let page = await context.newPage();
let checks = 0;
const errors = [];
page.on("pageerror", e => errors.push(e.message));

const check = (condition, message) => { assert(condition, message); checks++; console.log("✓", message); };
const snapshot = () => page.evaluate(async () => {
  const r = await fetch("/api/manage?action=data");
  if (!r.ok) throw new Error(`API ${r.status}`);
  return r.json();
});
const waitHeading = name => page.getByRole("heading", { name }).waitFor({ timeout: 30000 });
const navDesktop = label => page.getByRole("navigation", { name: "Navigation principale" }).getByRole("button", { name: new RegExp(`^${label}`) }).click();
const navMobileCoach = label => page.getByRole("navigation", { name: "Navigation mobile" }).getByRole("button", { name: new RegExp(`^${label}`) }).click();
const navMember = label => page.getByRole("navigation", { name: "Mon espace" }).getByRole("button", { name: label }).click();
const closeDialog = () => page.getByRole("button", { name: "Fermer la fenêtre", exact: true }).click();
const pending = () => page.evaluate(() => new Promise((resolve, reject) => {
  const q = indexedDB.open("yirou-private-v1", 1);
  q.onsuccess = () => {
    const db = q.result;
    const r = db.transaction("pending").objectStore("pending").getAll();
    r.onsuccess = () => { resolve(r.result); db.close(); };
    r.onerror = () => reject(r.error);
  };
  q.onerror = () => reject(q.error);
}));
async function waitUntil(fn, message, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(message);
}

try {
  await mkdir("artifacts", { recursive: true });
  const response = await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
  check(response.status() === 200, "La page de prévisualisation répond HTTP 200");
  await waitHeading("Bonjour, Coach 👋");
  await page.evaluate(() => document.fonts.ready);

  // Priorité 1 & 5 : espace coach épuré (5 onglets, 4 KPIs essentiels, aucune ancienne sidebar)
  check((await page.locator(".sidebar").count()) === 0, "Ancienne barre latérale lourde supprimée");
  check((await page.locator(".cc-desktop-nav > button").count()) === 5, "Navigation coach réduite à 5 onglets clairs");
  check((await page.locator(".cc-kpi-grid > .cc-kpi").count()) === 4, "Tableau de bord limité aux 4 indicateurs essentiels");
  check((await snapshot()).members.length === 128, "Les chiffres proviennent bien de PostgreSQL");
  await page.screenshot({ path: `artifacts/coach-${type.name()}-desktop.png`, fullPage: true });

  // Priorité 3 : action rapide Ajouter un client + abonnement 1 semaine (3 000 FCFA)
  await page.getByRole("button", { name: "Ajouter un client" }).click();
  const name = "TEST Coach " + Date.now();
  await page.getByLabel("Nom et prénom *").fill(name);
  await page.getByLabel("Téléphone / WhatsApp *").fill("01 97 12 34 56");
  await page.getByLabel("Objectif sportif").fill("Prise de masse propre");
  await page.getByRole("button", { name: "Créer et choisir une formule" }).click();
  await waitHeading("Ajouter ou renouveler un abonnement");
  await page.locator(".formula").filter({ hasText: "1 semaine" }).click();
  check(await page.getByRole("button", { name: "Confirmer le paiement", exact: true }).isDisabled(), "Paiement bloqué sans confirmation explicite");
  await page.getByLabel(/Je confirme avoir réellement reçu/).check();
  await page.getByRole("button", { name: "Confirmer le paiement", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });

  let data = await snapshot();
  const created = data.members.find(m => m.name === name);
  check(Boolean(created), "Le client créé via action rapide est en base");
  check(data.payments.some(p => p.memberId === created.id && p.amount === 3000 && p.status === "confirmed"), "Paiement 1 semaine (3 000 FCFA) confirmé");

  // Priorité 2 : onglet Présences - recherche + pointage en 1 clic + anti-doublon immédiat
  await navDesktop("Présences");
  await waitHeading("Présences");
  await page.getByPlaceholder("Nom, téléphone, code YTF ou QR…").fill(name);
  const row = page.locator(".cc-checkin-row").filter({ hasText: name });
  await row.getByRole("button", { name: "Enregistrer sa présence" }).click();
  await waitUntil(async () => (await row.locator(".cc-checkin-btn.done").count()) === 1, "Le bouton anti-doublon n’est pas passé à Déjà pointé");
  check(await row.locator(".cc-checkin-btn.done").isDisabled(), "Double enregistrement empêché immédiatement après le pointage");
  data = await snapshot();
  check(data.visits.filter(v => v.memberId === created.id && v.status === "confirmed").length === 1, "La présence horodatée est enregistrée en base");
  await page.getByPlaceholder("Nom, téléphone, code YTF ou QR…").fill("");
  await page.screenshot({ path: `artifacts/coach-${type.name()}-attendance.png`, fullPage: false });

  // Priorité 4 & 6 : Fiche client + bouton WhatsApp avec gestion d'indicatif (+229 auto) + message modifiable + validation
  await navDesktop("Clients");
  await waitHeading("Clients");
  await page.getByPlaceholder("Nom, numéro WhatsApp ou identifiant YTF…").fill(name);
  check((await page.locator(".cc-client-card").count()) === 1, "La recherche client filtre proprement les cartes");
  await page.locator(".cc-client-card").getByRole("button", { name: "Ouvrir la fiche" }).click();
  await waitHeading("Fiche client");
  await page.waitForTimeout(350);
  const profileText = await page.getByRole("dialog").innerText();
  check(profileText.includes("Prise de masse propre") && profileText.includes("1 semaine"), "La fiche regroupe abonnement, visites et objectif sportif");
  await page.screenshot({ path: `artifacts/coach-${type.name()}-profile.png`, fullPage: false });

  // Vérification relance WhatsApp depuis la fiche (client créé avec numéro local 01 97 12 34 56 -> +2290197123456)
  await page.getByRole("button", { name: /sur WhatsApp/ }).click();
  await waitHeading("Relancer sur WhatsApp");
  const waDialog = page.getByRole("dialog");
  const initialMsg = await waDialog.locator("textarea").inputValue();
  check(initialMsg.includes("Bonjour TEST") && initialMsg.includes("Yirou Très Fort") && initialMsg.includes("arrive à expiration"), "Message WhatsApp personnalisé pré-rempli automatiquement");
  check((await waDialog.innerText()).includes("+2290197123456"), "Indicatif international Bénin (+229) appliqué au numéro local");
  const waLink = waDialog.locator("a", { hasText: "Ouvrir dans WhatsApp" });
  check((await waLink.getAttribute("aria-disabled")) === "true", "Envoi WhatsApp bloqué sans validation du coach");
  await waDialog.locator("textarea").fill(initialMsg + " À très vite !");
  await waDialog.getByLabel(/J’ai relu le message/).check();
  const href = await waLink.getAttribute("href");
  check(href.startsWith("https://wa.me/2290197123456?text=") && decodeURIComponent(href.split("?text=")[1]).endsWith("À très vite !"), "Lien wa.me prêt avec numéro international et message modifié");
  await page.screenshot({ path: `artifacts/coach-${type.name()}-whatsapp.png`, fullPage: false });
  await closeDialog();

  // Relance WhatsApp pour un client déjà expiré (onglet Plus -> Relances WhatsApp)
  await navDesktop("Plus");
  await waitHeading("Plus d’options");
  await page.getByRole("button", { name: /Relances WhatsApp/ }).click();
  await waitHeading("Relances WhatsApp");
  await page.getByRole("tab", { name: /Déjà expirés/ }).click();
  await page.getByRole("button", { name: "Relancer sur WhatsApp" }).first().click();
  const expMsg = await page.getByRole("dialog").locator("textarea").inputValue();
  check(expMsg.includes("est arrivé à expiration") && expMsg.includes("Yirou Très Fort"), "Relance WhatsApp adaptée aux abonnements déjà expirés");
  await closeDialog();

  // Finances : CSV + Reçu imprimable / PDF
  await navDesktop("Finances");
  await waitHeading("Finances");
  const dlPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV", exact: true }).click();
  check((await dlPromise).suggestedFilename() === "yirou-encaissements.csv", "Export CSV des encaissements fonctionnel");
  await page.getByRole("button", { name: "Voir le reçu", exact: true }).first().click();
  await waitHeading("Reçu d’encaissement");
  check((await page.locator(".receipt").innerText()).includes("DÉMONSTRATION"), "Reçu imprimable clairement identifié");
  if (type.name() === "chromium") {
    await page.pdf({ path: "artifacts/receipt.pdf", format: "A4" });
    check(true, "PDF du reçu généré proprement");
  }
  await closeDialog();

  // Service worker + Manifest PWA
  await navDesktop("Accueil");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await waitUntil(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), "Service worker inactif");
  check(true, "Service worker actif et en contrôle de l’application");
  const manifest = await page.evaluate(async () => (await fetch("/manifest.webmanifest")).json());
  check(manifest.display === "standalone" && manifest.icons.some(i => i.sizes === "512x512"), "Manifeste PWA valide");

  // Offline First coach : 2 présences mises en attente, anti-doublon local, conflit serveur + synchronisation
  data = await snapshot();
  const now = Date.now();
  const candidates = data.members.filter(
    m => m.code !== "YTF-0001" && m.id !== created.id &&
      data.subscriptions.some(s => s.memberId === m.id && s.status === "active" && s.planName === "1 semaine" && new Date(s.startsAt) <= new Date() && new Date(s.endsAt) > new Date()) &&
      !data.visits.some(v => v.memberId === m.id && v.status === "confirmed" && new Date(v.occurredAt).getTime() > now - 15 * 60000),
  ).slice(0, 2);
  assert.equal(candidates.length, 2, "Deux membres actifs nécessaires pour le test hors ligne");

  await navDesktop("Présences");
  await context.setOffline(true);
  await page.locator(".cc-sync-pill").filter({ hasText: "Hors ligne" }).waitFor();
  for (const m of candidates) {
    await page.getByPlaceholder("Nom, téléphone, code YTF ou QR…").fill(m.code);
    const cRow = page.locator(".cc-checkin-row").filter({ hasText: m.code });
    await cRow.getByRole("button", { name: "Mettre en attente" }).click();
    await waitUntil(async () => (await cRow.locator(".cc-checkin-btn.done").count()) === 1, "Présence hors ligne non marquée en attente");
  }
  const queued = await pending();
  check(queued.length === 2 && new Set(queued.map(q => q.id)).size === 2, "2 présences hors ligne stockées avec UUID uniques");

  await page.reload({ waitUntil: "domcontentloaded" });
  await waitHeading("Bonjour, Coach 👋");
  check((await pending()).length === 2, "Les présences en attente survivent à un rechargement hors ligne");

  // Annulation côté serveur pendant que le coach est hors ligne -> doit générer un conflit explicite
  const conflicting = data.subscriptions.find(s => s.memberId === candidates[1].id && s.status === "active" && new Date(s.startsAt) <= new Date() && new Date(s.endsAt) > new Date());
  const cookie = (await context.cookies()).map(c => `${c.name}=${c.value}`).join("; ");
  const cancelled = await fetch(`${base}/api/manage?action=cancel-payment`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-yirou": "1", Cookie: cookie },
    body: JSON.stringify({ id: conflicting.paymentId, reason: "TEST Conflit hors ligne" }),
  });
  check(cancelled.status === 200, "Changement serveur simulé pendant la déconnexion");

  await context.setOffline(false);
  await waitUntil(async () => {
    const q = await pending();
    return q.length === 1 && Boolean(q[0].error);
  }, "La synchronisation ou le conflit n’a pas été traité");
  data = await snapshot();
  check(data.visits.filter(v => v.id === queued.find(q => q.memberId === candidates[0].id).id).length === 1, "Présence valide synchronisée exactement une fois");
  check((await pending())[0].error.includes("Aucun abonnement valide"), "Conflit affiché honnêtement sans fausse confirmation");

  await page.locator(".cc-sync-pill").click();
  await waitHeading("Synchronisation hors ligne");
  page.once("dialog", d => d.accept());
  await page.getByRole("button", { name: "Retirer cette présence en attente" }).click();
  await waitUntil(async () => (await pending()).length === 0, "Impossible de retirer la présence en conflit");
  await closeDialog();

  // Responsive mobile 390 px & tablette 768 px (aucun débordement horizontal + 5 onglets bas)
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(300);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `Aucun débordement horizontal coach à ${width} px`);
    await page.screenshot({ path: `artifacts/coach-${type.name()}-${width}.png`, fullPage: false });
  }
  await page.screenshot({ path: `artifacts/coach-${type.name()}-390-full.png`, fullPage: true });
  await navMobileCoach("Présences");
  await waitHeading("Présences");
  await page.waitForTimeout(350);
  await page.screenshot({ path: `artifacts/coach-${type.name()}-390-attendance.png`, fullPage: false });
  await navMobileCoach("Clients");
  await waitHeading("Clients");
  await page.waitForTimeout(350);
  await page.screenshot({ path: `artifacts/coach-${type.name()}-390-clients.png`, fullPage: false });

  // Bascule vers l'espace client simplifié (4 onglets) + tests hors ligne complets
  await navMobileCoach("Plus");
  await page.getByRole("button", { name: /Tester l’espace client/ }).first().click();
  await waitHeading(/Bonjour, Koffi/);
  const personal = await snapshot();
  check(personal.members.length === 1 && !("notesPrivate" in personal.members[0]), "Espace client isolé à son propre dossier sans note privée");
  check((await page.locator(".mc-tabbar button").count()) === 4, "Espace client simplifié à 4 onglets intact");

  await context.setOffline(true);
  await page.locator(".mc-conn-off").waitFor();
  await page.close();
  page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await waitHeading(/Bonjour, Koffi/);
  check(true, "Espace client rouvert dans un nouvel onglet sans Internet");

  await navMember("Abonnement");
  await waitHeading("Mon abonnement");
  check((await page.locator("main").innerText()).includes("Coaching complet"), "Abonnement et avantages consultables hors ligne");
  await navMember("Historique");
  await waitHeading("Mon historique");
  check((await page.locator(".mc-row").count()) > 0, "Paiements synchronisés consultables hors ligne");
  await page.getByRole("tab", { name: /Présences/ }).click();
  check((await page.locator("main").innerText()).includes("Séances effectuées"), "Présences synchronisées consultables hors ligne");
  await navMember("Profil");
  await waitHeading("Mon profil");
  check((await page.locator("main").innerText()).includes("Squat"), "Progression sportive consultable hors ligne");

  const cacheSafe = await page.evaluate(async () => {
    const keys = await caches.keys();
    for (const key of keys) {
      const cache = await caches.open(key);
      for (const r of await cache.keys()) {
        if (new URL(r.url).pathname.startsWith("/api/")) return false;
      }
    }
    return true;
  });
  check(cacheSafe, "Aucune API privée dans Cache Storage");

  // Données anciennes > 24 h
  await page.evaluate(() => new Promise((resolve, reject) => {
    const q = indexedDB.open("yirou-private-v1", 1);
    q.onsuccess = () => {
      const db = q.result;
      const tx = db.transaction("private", "readwrite");
      const store = tx.objectStore("private");
      const r = store.get("snapshot");
      r.onsuccess = () => {
        r.result.syncedAt = new Date(Date.now() - 49 * 3600000).toISOString();
        store.put(r.result, "snapshot");
      };
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => reject(tx.error);
    };
  }));
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitHeading(/Bonjour, Koffi/);
  check((await page.locator(".mc-conn-old").innerText()).includes("peut-être changé"), "Avertissement affiché pour les données de plus de 24 h");

  // Déconnexion hors ligne -> effacement IndexedDB
  await navMember("Profil");
  await page.getByRole("button", { name: /Me déconnecter/ }).click();
  await waitHeading("Content de vous retrouver.");
  const localCleared = await page.evaluate(() => new Promise(resolve => {
    const q = indexedDB.open("yirou-private-v1", 1);
    q.onsuccess = () => {
      const db = q.result;
      const r = db.transaction("private").objectStore("private").get("snapshot");
      r.onsuccess = () => { resolve(!r.result); db.close(); };
    };
  }));
  check(localCleared, "Déconnexion hors ligne efface IndexedDB");
  await context.setOffline(false);

  check(errors.length === 0, `Aucune erreur JavaScript (${errors.join("; ")})`);
  console.log(`\n${checks} contrôles navigateur réussis avec ${type.name()}.`);
} catch (error) {
  console.error(error);
  await page.screenshot({ path: "artifacts/browser-failure.png", fullPage: true }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
