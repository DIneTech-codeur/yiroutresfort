import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDuration, dayKey, dayStart, DEFAULT_PLANS, isActive, revenue, csvCell, renewalAlerts, expiredMembers, normalizeWhatsAppPhone, normalizeLogin, parseMemberQr, buildWhatsAppReminder, buildWhatsAppUrl, hasRecentVisit, type Snapshot, type Payment, type Subscription, type Visit } from "../src/lib/domain";
import { hashPassword, verifyPassword } from "../src/lib/auth";

test("Les cinq tarifs officiels et droits au tapis sont exacts", () => {
  assert.deepEqual(DEFAULT_PLANS.map(p => p.price), [500,1000,3000,7000,10000]);
  assert.deepEqual(DEFAULT_PLANS.map(p => p.treadmill), [false,true,true,true,true]);
  assert.deepEqual(DEFAULT_PLANS.map(p => [p.duration,p.unit]), [[1,"session"],[1,"session"],[7,"day"],[14,"day"],[1,"month"]]);
});
test("Le mois calendaire borne le 31 janvier au 28 février", () => {
  assert.equal(addDuration(new Date("2025-01-31T00:00:00+01:00"),1,"month").toISOString(),"2025-02-27T23:00:00.000Z");
});
test("Le 31 janvier devient le 29 février lors d’une année bissextile", () => {
  assert.equal(dayKey(addDuration(new Date("2024-01-31T00:00:00+01:00"),1,"month")),"2024-02-29");
});
test("Les sept jours franchissent correctement le changement de mois", () => {
  assert.equal(dayKey(addDuration(new Date("2025-02-23T00:00:00+01:00"),7,"day")),"2025-03-02");
  assert.equal(dayKey(addDuration(new Date("2025-12-25T00:00:00+01:00"),14,"day")),"2026-01-08");
});
test("Le minuit béninois est cohérent avec UTC+1", () => {
  assert.equal(dayKey("2026-05-01T23:10:00Z"),"2026-05-02");
  assert.equal(dayStart("2026-05-01T23:10:00Z").toISOString(),"2026-05-01T23:00:00.000Z");
});
test("La fin de validité est exclusive et une annulation interdit l’accès", () => {
  const s={status:"active",startsAt:"2026-05-01T00:00:00Z",endsAt:"2026-05-08T00:00:00Z"} as Subscription;
  assert.equal(isActive(s,new Date("2026-05-01T00:00:00Z")),true);
  assert.equal(isActive(s,new Date("2026-05-07T23:59:59Z")),true);
  assert.equal(isActive(s,new Date("2026-05-08T00:00:00Z")),false);
  assert.equal(isActive({...s,status:"cancelled"},new Date("2026-05-04")),false);
});
test("Seuls les paiements confirmés entrent dans les recettes", () => {
  const rows=[{amount:10000,status:"confirmed",createdAt:"2026-05-01T12:00:00Z"},{amount:7000,status:"cancelled",createdAt:"2026-05-01T12:00:00Z"},{amount:500,status:"confirmed",createdAt:"2026-04-30T12:00:00Z"}] as Payment[];
  assert.equal(revenue(rows),10500);
  assert.equal(revenue(rows,new Date("2026-05-01"),new Date("2026-06-01")),10000);
});
test("L’export CSV neutralise les formules et échappe les guillemets", () => {
  assert.equal(csvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(csvCell('Koffi "test"'),'"Koffi ""test"""');
  assert.equal(csvCell('+229 01 00 00 00 00'),'"\'+229 01 00 00 00 00"');
});
test("Les mots de passe sont salés, hachés et vérifiés sans clair", () => {
  const password="mot-de-passe-fictif-pour-test";
  const a=hashPassword(password),b=hashPassword(password);
  assert.notEqual(a,b);assert(!a.includes(password));assert(verifyPassword(password,a));assert(!verifyPassword("incorrect",a));
});

test("Les rappels couvrent J-3 et le jour de l’expiration", () => {
  const data = { members: [1,2,3].map(id=>({id:String(id),status:"active"})), subscriptions: [
    {memberId:"1",status:"active",startsAt:"2026-05-01T00:00:00+01:00",endsAt:"2026-05-03T00:00:00+01:00"},
    {memberId:"2",status:"active",startsAt:"2026-05-01T00:00:00+01:00",endsAt:"2026-05-06T00:00:00+01:00"},
    {memberId:"3",status:"active",startsAt:"2026-05-01T00:00:00+01:00",endsAt:"2026-05-08T00:00:00+01:00"},
  ] } as unknown as Snapshot;
  const alerts=renewalAlerts(data,new Date("2026-05-03T12:00:00+01:00"));
  assert.equal(alerts.length,2); assert.equal(alerts[0].expiredToday,true); assert.equal(alerts[0].days,0); assert.equal(alerts[1].days,3);
});

test("La normalisation WhatsApp gère indicatif international, préfixe 00 et numéros béninois locaux", () => {
  assert.deepEqual(normalizeWhatsAppPhone("+229 01 97 12 34 56"), { digits: "2290197123456", formatted: "+2290197123456", valid: true, assumedDefault: false });
  assert.deepEqual(normalizeWhatsAppPhone("00229 97 12 34 56"), { digits: "22997123456", formatted: "+22997123456", valid: true, assumedDefault: false });
  assert.deepEqual(normalizeWhatsAppPhone("01 97 12 34 56"), { digits: "2290197123456", formatted: "+2290197123456", valid: true, assumedDefault: true });
  assert.deepEqual(normalizeWhatsAppPhone("97 12 34 56"), { digits: "22997123456", formatted: "+22997123456", valid: true, assumedDefault: true });
  assert.deepEqual(normalizeWhatsAppPhone("+33 6 12 34 56 78"), { digits: "33612345678", formatted: "+33612345678", valid: true, assumedDefault: false });
  assert.equal(normalizeWhatsAppPhone("1234").valid, false);
});

test("Les messages WhatsApp sont personnalisés avec prénom, date complète et nom de la salle", () => {
  const soon = buildWhatsAppReminder({ memberName: "Koffi Agossou", kind: "expiring_soon", expiresAt: "2026-12-11T00:00:00+01:00" });
  assert(soon.includes("Bonjour Koffi"));
  assert(soon.includes("Yirou Très Fort"));
  assert(soon.includes("11 décembre 2026"));
  assert(soon.includes("arrive à expiration"));

  const expired = buildWhatsAppReminder({ memberName: "Grâce Dossou", kind: "expired", expiresAt: "2026-12-01T00:00:00+01:00" });
  assert(expired.includes("Bonjour Grâce"));
  assert(expired.includes("1 décembre 2026"));
  assert(expired.includes("est arrivé à expiration"));

  const url = buildWhatsAppUrl("2290197123456", soon);
  assert(url.startsWith("https://wa.me/2290197123456?text="));
  assert.equal(decodeURIComponent(url.split("?text=")[1]), soon);
});

test("La détection des abonnements expirés ignore les clients actifs, inactifs ou annulés", () => {
  const data = {
    members: [
      { id: "a", status: "active" },
      { id: "b", status: "active" },
      { id: "c", status: "inactive" },
      { id: "d", status: "active" },
    ],
    subscriptions: [
      { memberId: "a", status: "active", startsAt: "2026-11-01T00:00:00+01:00", endsAt: "2026-11-15T00:00:00+01:00" },
      { memberId: "b", status: "active", startsAt: "2026-12-01T00:00:00+01:00", endsAt: "2026-12-20T00:00:00+01:00" },
      { memberId: "c", status: "active", startsAt: "2026-11-01T00:00:00+01:00", endsAt: "2026-11-15T00:00:00+01:00" },
      { memberId: "d", status: "cancelled", startsAt: "2026-11-01T00:00:00+01:00", endsAt: "2026-11-15T00:00:00+01:00" },
    ],
  } as unknown as Snapshot;
  const expired = expiredMembers(data, new Date("2026-12-04T12:00:00+01:00"));
  assert.equal(expired.length, 1);
  assert.equal(expired[0].member.id, "a");
});

test("L’anti-doublon local détecte les présences confirmées et en attente sous 15 minutes", () => {
  const base = new Date("2026-12-04T10:00:00Z").getTime();
  const visits = [{ memberId: "m1", status: "confirmed", occurredAt: "2026-12-04T09:50:00Z" }] as Visit[];
  const pending = [{ memberId: "m2", occurredAt: "2026-12-04T09:55:00Z" }];
  assert.equal(hasRecentVisit(visits, pending, "m1", base)?.kind, "confirmed");
  assert.equal(hasRecentVisit(visits, pending, "m2", base)?.kind, "pending");
  assert.equal(hasRecentVisit(visits, pending, "m1", base + 20 * 60000), null);
});

test("L\u2019identifiant de connexion accepte e-mail ou t\u00e9l\u00e9phone dans tous les formats b\u00e9ninois", () => {
  assert.equal(normalizeLogin("  Coach@Yirou.TEST "), "coach@yirou.test");
  assert.equal(normalizeLogin("01 91 17 53 58"), "2290191175358");
  assert.equal(normalizeLogin("+229 01 91 17 53 58"), "2290191175358");
  assert.equal(normalizeLogin("00229 0191175358"), "2290191175358");
  assert.equal(normalizeLogin("2290191175358"), "2290191175358");
  assert.equal(normalizeLogin("97 00 00 00"), "22997000000");
});

test("Le QR de la carte membre est reconnu uniquement avec le bon format", () => {
  const id = "3f2b8c1e-9a4d-4c7b-8e21-5d6f7a8b9c0d";
  assert.equal(parseMemberQr(`YTF:${id}`), id);
  assert.equal(parseMemberQr(`  ytf:${id.toUpperCase()}  `), id);
  assert.equal(parseMemberQr(id), null);
  assert.equal(parseMemberQr("https://exemple.com"), null);
  assert.equal(parseMemberQr("YTF:pas-un-identifiant"), null);
});
