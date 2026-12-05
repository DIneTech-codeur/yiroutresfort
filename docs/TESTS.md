# Compte rendu de recette - prévisualisation

## Passage de mise en production (connexion par téléphone, réinitialisation, entretien)

Vérifié sur PostgreSQL 16 local avec le build de production Next.js :

| Vérification | Résultat |
| --- | --- |
| `tsc --noEmit`, `eslint .`, `npm run build` | Réussis, sans erreur |
| Tests unitaires (`npm run test:unit`) | **15 / 15** (dont les formats de numéros de connexion) |
| Contrôles API et sécurité (`tests/api.mjs`) | **91 / 91** (dont activation par téléphone, réinitialisation d'accès, fermeture des anciennes sessions, usage unique des liens) |
| Migration initiale `drizzle/0000_init.sql` appliquée sur base vide | Réussie |
| Purge des démos par `/api/cron/maintenance` (401 sans secret) | Démos supprimées, espace réel intact |
| Démonstration sans `ENABLE_DEMO=true` | Refusée (403) |

Scan QR : `parseMemberQr` couvert par les tests unitaires (16 / 16) ; la bibliothèque `jsqr` relit correctement un QR `YTF:<identifiant>` généré à 108, 200 et 400 px. Le flux caméra lui-même est à valider sur un vrai téléphone en HTTPS.

Non rejoués dans ce passage : `tests/browser.mjs` et `tests/persistence.mjs` (navigateurs Playwright), le workflow GitHub Actions de sauvegarde, le cron Vercel et les essais sur appareils réels. À faire avant la mise en service.

## Refonte de l’espace coach & rappels WhatsApp (dernière intervention)

L’espace coach a été entièrement reconstruit (`src/components/coach-space.tsx`), l’ancien `src/components/views.tsx` a été supprimé, la fiche client et le générateur WhatsApp (`src/components/dialogs.tsx`) ont été modernisés, et les suites `tests/browser.mjs` et `tests/persistence.mjs` ont été réécrites pour couvrir les deux nouveaux espaces (coach et client).

| Vérification | Résultat |
| --- | --- |
| `next typegen`, `tsc --noEmit`, `eslint .`, `npm run build` | Réussis, zéro erreur, zéro avertissement |
| Tests unitaires (`tests/domain.test.ts`) | **14 / 14** (inclut normalisation WhatsApp `+229`/`00`/E.164, messages personnalisés, expirés et anti-doublon local 15 min) |
| Contrôles API et sécurité (`tests/api.mjs`) | **81 / 81** |
| Suite navigateur complète (`tests/browser.mjs`, Chromium) | **40 / 40**, zéro erreur JavaScript |
| Persistance après redémarrage navigateur (`tests/persistence.mjs`) | **7 / 7** |
| Connexion des 5 comptes de test (`coach`, `koffi`, `grace`, `bientot`, `expire`) | **5 / 5** |
| Inspection visuelle des captures mobile (390 px) & PC (1440 px) | Validée après 3 finitions (suppression bouton redondant, `aria-label` onglets, position toast mobile) |

## Refonte de l’espace client (intervention précédente)

L’espace client a été entièrement reconstruit (`src/components/member-space.tsx`) : une seule page, quatre onglets en bas d’écran, aucun menu latéral. Vérifications effectuées :

| Vérification | Résultat |
| --- | --- |
| TypeScript, ESLint, build de production | Réussis après correction de deux erreurs ESLint (horloge réactive, état hors effet) |
| 81 contrôles API et sécurité relancés | 81 / 81 |
| 10 tests unitaires relancés | 10 / 10 |
| Connexion membre, 4 onglets, absence de barre latérale coach | Réussi (mobile 390 px) |
| Abonnement visible dès l’accueil, expiration lisible | Réussi |
| Onglet abonnement : dates, prix payé, avantages, formules, anciens abonnements | Réussi |
| Onglet historique : paiements, reçus, présences, « voir plus » | Réussi |
| Onglet profil : identité, carte QR, objectif, progression, actions | Réussi |
| Trois états d’abonnement (actif / J-3 / expiré) | Vérifiés avec trois comptes réels, captures `artifacts/mc-etat-*.png` |
| Réouverture hors ligne et navigation sur les 4 onglets | Réussi |
| Bandeau hors ligne avec date de dernière synchronisation et « Réessayer » | Réussi |
| Barre d’onglets collée en bas, aucun contenu masqué | Vérifié par mesure (844 px) |
| Débordement horizontal à 390 px | Aucun |
| Reçu depuis un paiement | Réussi |
| Déconnexion depuis le profil | Réussi |
| Espace coach non régressé (8 pages, création membre + paiement) | Réussi |
| Parcours complet via le lien public | 8 / 8 contrôles, zéro erreur JavaScript |

**Limite honnête :** `tests/browser.mjs` et `tests/persistence.mjs` ont été écrits pour l’ancienne interface membre. Ils n’ont pas été réécrits pour les quatre onglets et ne constituent donc pas, en l’état, une recette automatisée du nouvel espace client. Les vérifications ci-dessus ont été faites par parcours dédiés. La réécriture de ces deux suites reste à faire avant mise en production.

## Version examinée

Application Yirou Très Fort avec PostgreSQL local géré, API Drizzle, PWA et données fictives isolées. Les tests n’ont pas été effectués sur une base commerciale. Aucun ZIP de livraison n’a été créé.

Lien temporaire vérifié : https://boulder-footage-mit-luggage.trycloudflare.com

Le lien de port natif du bac à sable exige un jeton de plateforme (403 sans jeton). Le lien ci-dessus est un tunnel de démonstration HTTPS distinct, ouvert et testé dans Chromium sans en-tête privé. Il est temporaire, sans garantie de disponibilité et cesse de fonctionner avec le bac à sable ou son processus de tunnel.

## Résultats obtenus

| Vérification | Résultat |
| --- | --- |
| Génération des routes et types Next.js | Réussie |
| TypeScript sans émission | Réussi |
| Build de production Next.js | Réussi |
| ESLint | Réussi, sans avertissement |
| Santé runtime / PostgreSQL | Réussie |
| Tests unitaires | **10 / 10** |
| Contrôles API et sécurité via URL publique | **81 / 81** |
| Parcours Chromium via URL publique | **32 / 32** |
| Parcours Firefox sur le serveur de prévisualisation | **31 / 31** |
| Redémarrage complet du navigateur et serveur indisponible | **7 / 7** |
| Sauvegarde chiffrée / restauration isolée | Réussie, 4 vérifications |
| Audit npm des dépendances de production | 0 vulnérabilité signalée au moment de la recette |

Les contrôles navigateur comprennent : inscription et abonnement via les formulaires, confirmation explicite, présence sans nouveau paiement, recherche et fiche membre, export CSV, reçu et PDF Chromium, manifeste et service worker, deux présences hors ligne persistantes, changement d’abonnement sur le serveur pendant la déconnexion, synchronisation idempotente, conflit conservé avec explication, retrait contrôlé de l’opération locale, responsive à 768 et 390 px, navigation mobile, espace membre limité à son dossier, consultation des historiques et progression sans réseau, absence d’API dans Cache Storage, avertissement après 24 h, effacement à la déconnexion et refus de rouvrir le dossier après celle-ci. Aucune erreur JavaScript non interceptée n’a été observée sur ces parcours.

Le test de persistance supplémentaire ferme entièrement le processus Chromium, relance un profil persistant sans réseau et consulte le dossier membre. Un autre contrôle rend uniquement `/api/health` indisponible alors que `navigator.onLine` est vrai : l’interface signale correctement l’absence de serveur.

Les tests API incluent les cinq formules et leurs droits au tapis, dates, renouvellement non destructif, refus sans confirmation, suivi Mobile Money avec référence, désactivation d’un moyen de paiement, historique, annulation motivée et révision des droits/recettes, dépenses, équipement, consentement au poids, messages, activation unique, connexion avec mot de passe, notes privées absentes de la réponse membre, restrictions de rôle, isolation entre workspaces, anti-CSRF, cookie HttpOnly/SameSite et limitation des tentatives.

La restauration a été réalisée dans une base temporaire créée pour ce test puis supprimée. Membres, paiements, présences et somme des recettes confirmées étaient identiques à la source. Une mauvaise clé a été rejetée avant modification de la base de restauration. Aucune sauvegarde automatique planifiée n’est activée.

## Problèmes trouvés et corrigés

- Police initiale au mauvais format : remplacée par la véritable WOFF2 variable et licence jointe.
- Deux lectures directes de l’horloge pendant le rendu : remplacées par une horloge réactive, puis ESLint relancé avec succès.
- Dépendance transitive critique initiale : version corrigée installée ; audit de production désormais sans alerte.
- Dépendances système de test absentes : Chromium/Firefox et leurs bibliothèques installés.
- Retour réseau Firefox non signalé immédiatement après une navigation hors ligne : ajout d’une vérification de santé toutes les 15 secondes hors ligne, sans dépendre uniquement des événements du navigateur. Le parcours complet Firefox a ensuite été relancé et réussi.
- URL native protégée : aucune prétention d’accès public sur cette adresse ; tunnel HTTPS temporaire distinct et vérifié.

## Limites / étapes avant production

- Installer et fermer/réouvrir la PWA sur de vrais iPhone, iPad, Android et ordinateurs cibles. Les essais Safari et Edge natifs restent à faire. Les viewports automatisés ne remplacent pas un appareil physique.
- Le premier compte coach réel exige SETUP_TOKEN et ENABLE_DEMO=false. La création du compte administrateur commercial n’a pas été effectuée dans cette recette.
- Les données hors ligne ne sont que la dernière copie synchronisée ; elles ne prouvent pas les droits d’accès actuels. Le stockage peut être évincé et n’est pas un coffre-fort chiffré par un code utilisateur.
- Pas de validation opérateur Mobile Money automatique, de remboursement bancaire, d’envoi automatique de SMS/WhatsApp/push ni de récupération d’e-mail automatisée.
- Les brouillons WhatsApp ont une interface de préparation et validation ; aucun message réel n’a été envoyé pendant les tests.
- L’invite native d’installation PWA et les comportements de suspension iOS nécessitent la recette sur appareils physiques.
- Planifier sauvegardes, rétention/purge, supervision, récupération de compte, audit de sécurité et vérification des obligations de protection des données avant ouverture commerciale.
- L’audit complet du poste de développement conserve des alertes modérées dans l’outillage ESLint/Drizzle/esbuild. Elles ne figurent pas dans l’audit des dépendances de production ; leur mise à niveau reste à suivre.
- Ne pas utiliser les données fictives pour une vraie comptabilité. Le passage en production crée un workspace indépendant sans membres inventés.

## Reproduire

Commandes et prérequis dans README.md. La suite API met volontairement en évidence la limitation des tentatives de connexion ; une relance immédiate depuis la même IP peut recevoir 429 pendant 15 minutes. Ne pas désactiver le contrôle pour faire passer un test. Utiliser uniquement une instance de recette dédiée.
