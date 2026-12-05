# YIROU TRÈS FORT

Application indépendante de gestion de salle de sport, en français, pour un coach au Bénin. **Chaque salle a sa propre copie de l’application (code, base de données et hébergement séparés).** Voir `docs/NOUVELLE-SALLE.md` pour créer la copie d’une nouvelle salle et la section « Déploiement » ci-dessous pour la mise en ligne.

## Architecture

- Next.js App Router et TypeScript ; interface React responsive, identité originale noir/orange, logo SVG et icônes PWA.
- PostgreSQL et Drizzle ORM. Le bac à sable utilise PostgreSQL local ; la même chaîne DATABASE_URL accepte une base Neon avec TLS. Aucune clé n’est exposée au navigateur.
- Séparation : `src/components` (interfaces), `src/app/api/manage` (API contrôlée par rôle), `src/lib/auth.ts`, `src/lib/domain.ts`, `src/lib/data.ts`, `src/db/schema.ts`, `src/lib/offline.ts`, `public/sw.js`.
- Le document HTML est une **coquille publique sans dossier personnel**. Toutes les données métier arrivent depuis une API authentifiée avec `Cache-Control: private, no-store`.
- Les espaces de démonstration sont isolés par `workspace_id`, même entre deux visiteurs. Les données fictives ne deviennent pas des données de production.

## Installation et démarrage

1. Installer Node.js 22+, PostgreSQL et les outils PostgreSQL si les sauvegardes locales sont utilisées.
2. Installer les dépendances avec `npm install`.
3. Copier `.env.example` vers `.env` et renseigner la base, la clé de configuration et le mode souhaité. Ne jamais committer `.env`.
4. Appliquer les migrations avec `npm run db:migrate` (dossier `drizzle/`). Après toute modification de `src/db/schema.ts` : `npm run db:generate`, relire le SQL généré, sauvegarder, puis `npm run db:migrate`. `npm run db:push` est réservé à une base de développement jetable.
5. Développement : `npm run dev`. Production : `npm run build`, puis le service d’hébergement Next.js. Dans la plateforme de prévisualisation, le démarrage est assuré par son runtime géré.
6. `GET /api/health` vérifie effectivement PostgreSQL.

### Premier compte coach réel

Configurer `ENABLE_DEMO=false` et un `SETUP_TOKEN` aléatoire long côté serveur. Depuis l’écran de connexion, choisir « Première installation ? Créer le compte coach ». Saisir nom, e-mail, mot de passe (au moins 12 caractères) et clé de configuration. Une transaction avec verrou PostgreSQL empêche la création de plusieurs salles de production. Aucun mot de passe administrateur prédéfini n’existe. Après création, retirer ou renouveler SETUP_TOKEN.

### Démonstration

La démonstration est **désactivée par défaut** : elle n’existe que si `ENABLE_DEMO=true` (développement et recette uniquement, jamais sur la base d’une vraie salle). Les espaces de démonstration sont supprimés automatiquement après 24 h (voir « Entretien automatique »). Un visiteur reçoit un cookie de session aléatoire HttpOnly et son propre espace fictif : 128 membres, cinq formules, paiements, présences et équipements de démonstration. **Aucun identifiant ou mot de passe public n’est codé en dur.** Le bouton « Tester l’espace membre » du pied de page ou de Paramètres ouvre le membre fictif. Le changement de rôle n’existe que dans un espace marqué `demo=true`.

Pour un partage à durée longue, prévoir un hébergement de recette stable. Un éventuel tunnel temporaire cesse de fonctionner lorsque le bac à sable ou le processus du tunnel s’arrête. L’URL du runtime peut exiger un jeton d’accès de plateforme : ne pas la confondre avec une URL publique vérifiée.

### Activer les membres

Créer le dossier, puis « Activer l’espace membre » dans sa fiche. Le lien individuel aléatoire est à usage unique, expire sous 48 heures et est stocké haché. Son identifiant de connexion est le **numéro de téléphone** de sa fiche (tous les formats sont acceptés : `01...`, `+229...`, `00229...`) ; il choisit seulement son mot de passe. Mot de passe oublié : dans sa fiche, le coach clique sur **« Réinitialiser son accès »** et envoie le nouveau lien de 48 h (l’ancien mot de passe et les anciennes sessions sont invalidés). L’API ne lui retourne jamais les notes privées du coach ni les dossiers d’autres membres.

## Espace coach simplifié

`src/components/coach-space.tsx` est pensé pour un coach seul qui gère sa salle depuis son téléphone (et fonctionne aussi confortablement sur tablette et ordinateur).

- **5 onglets clairs** (barre d’onglets en bas sur mobile, barre sombre compacte en haut sur ordinateur) : `Accueil`, `Présences`, `Clients`, `Finances`, `Plus`.
- **Accueil** : recherche client instantanée, les **4 chiffres clés** (clients inscrits, présences aujourd’hui, abonnements actifs, recettes du mois), les **actions rapides** (enregistrer une présence, ajouter un client, ajouter/renouveler un abonnement, enregistrer un paiement, rechercher un client), les **relances WhatsApp** urgentes et les dernières présences du jour.
- **Présences** : recherche rapide + bouton **« Enregistrer sa présence »** en 1 clic, horodatage automatique, mise à jour immédiate de l’historique et du compteur de visites, anti-doublon (15 min en ligne et hors ligne), mise en attente IndexedDB hors ligne et synchronisation automatique avec gestion honnête des conflits.
- **Clients & fiche client** : filtres (`Tous`, `Actifs`, `Bientôt expirés`, `Expirés`, `À la séance`, `Désactivés`), cartes lisibles et fiche complète (infos personnelles, abonnement et date d’expiration, paiements/reçus, historique des présences dont celles en attente, objectifs et suivi sportif, notes privées confidentielles, QR code, lien d’activation 48 h).
- **Relances WhatsApp** : détection automatique des abonnements qui expirent sous 3 jours / aujourd’hui et déjà expirés, bouton **« Relancer sur WhatsApp »** dans la fiche client, l’accueil, la liste clients et `Plus → Relances WhatsApp`. Message personnalisé pré-rempli (prénom, date d’expiration complète, `Yirou Très Fort`), modifiable avant envoi, normalisation internationale du numéro (indicatif Bénin `+229` ajouté automatiquement aux numéros locaux, support de `+...` et `00...`), et **validation explicite du coach** avant d’ouvrir `wa.me`.
- **Finances & Plus** : recettes jour / 7 jours / mois, courbe d’évolution, paiements avec reçus imprimables/PDF, annulation motivée, export CSV, dépenses séparées, matériel de la salle, messages aux clients, modification des tarifs et moyens de paiement.

## Espace client simplifié

`src/components/member-space.tsx` est une interface dédiée, volontairement séparée du tableau de bord coach. Elle ne réutilise ni la barre latérale ni les en-têtes du coach.

- **Une seule page**, quatre onglets en bas d'écran : Accueil, Abonnement, Historique, Profil. Aucun menu, aucun paramètre superflu.
- **Accueil** : Bonjour, la carte d'abonnement (formule, statut, date d'expiration, jours restants), trois chiffres (séances, dernière visite, montant réglé), dernière séance, mot du coach, deux raccourcis.
- **Abonnement** : dates de début et de fin, prix payé, avantages inclus, formules de la salle, anciens abonnements repliés.
- **Historique** : bascule Paiements / Présences, lignes larges, reçu imprimable en un toucher, « Voir plus » progressif.
- **Profil** : identité, carte numérique avec QR, objectif, progression (poids, performances, observations), installer l'application, aide, déconnexion.
- Trois états d'abonnement distincts : actif (vert), bientôt terminé à J-3 (orange), terminé (rouge), chacun avec un message clair.
- Hors ligne : bandeau unique en haut indiquant la date de la dernière synchronisation et un bouton « Réessayer ». Les données restent consultables.

Le membre n'a jamais accès aux notes privées du coach, ni aux données d'un autre membre, ni à aucune fonction d'écriture.

## Règles de gestion

Tarifs initialisés : séance classique **500 FCFA** sans tapis ; séance avec tapis **1 000 FCFA** ; 7 jours **3 000 FCFA** ; 14 jours **7 000 FCFA** ; mois calendaire **10 000 FCFA**. Tous les abonnements comprennent coaching, équipements et tapis roulant sans supplément. Le coach peut modifier les prix et activer/désactiver Espèces ou Mobile Money depuis Paramètres. Les paiements précédents gardent leur montant et leur formule d’origine.

- Dates serveur stockées en UTC, affichées en `Africa/Porto-Novo` (UTC+1). Dates de début inclusives, fins exclusives à 00:00 au Bénin. Un mois est calendaire : le 31 janvier devient le 28 ou 29 février.
- Un renouvellement commence à la fin de l’engagement existant, sans écraser son historique. Les paiements sont confirmés uniquement après une action explicite du coach.
- **Mobile Money est un suivi manuel, pas une intégration opérateur.** Le coach vérifie le transfert et renseigne une référence ; l’application ne débite aucun compte et n’effectue pas de remboursement automatique.
- La séance crée atomiquement paiement et présence. L’abonnement donne droit à l’entrée sans nouveau paiement. Les UUID d’opération rendent les réessais idempotents ; un verrou membre et une fenêtre de 15 minutes préviennent les doubles entrées.
- Annulation motivée : conservation des écritures, révocation de l’abonnement ou de la séance liée, correction des recettes confirmées. Les recettes ne sont pas présentées comme du bénéfice. Les dépenses sont séparées.
- Les rappels sont calculés à J-3 et le jour de l’échéance. Les messages sont accessibles après synchronisation. Les brouillons WhatsApp demandent validation puis envoi manuel par le coach.
- Le suivi du poids exige l’accord du membre. Les autres observations de progression sont partagées ; les notes privées restent dans le dossier coach.
- Reçus imprimables et PDF via la fonction d’impression du navigateur ; export CSV avec neutralisation des formules de tableur.

## PWA et Offline First

Voir `docs/OFFLINE.md` pour les stratégies et tests manuels.

- Manifest, service worker, ressources et police locales ; interface installable sans store.
- IndexedDB persiste le dernier instantané autorisé et les seules présences coach en attente. Les fichiers publics seuls entrent dans Cache Storage.
- Vérification de santé réelle du serveur, retour réseau, reprise d’application, synchronisation périodique et bouton manuel. `navigator.onLine` n’est pas une preuve suffisante de connexion.
- Une présence trop ancienne (plus de 24 h), un abonnement annulé ou un doublon reste en conflit avec un message. Le coach peut examiner puis retirer l’opération locale.
- Alerte de données anciennes, date de dernière synchronisation, aucune confirmation financière hors ligne.
- Déconnexion : suppression des données privées IndexedDB et de la file locale. Si hors ligne, blocage local de la reconnexion automatique et invalidation de la session au retour réseau.
- Les données locales ne sont pas chiffrées avec un code utilisateur : elles nécessitent un appareil verrouillé et un profil navigateur de confiance. Un appareil partagé doit toujours être déconnecté. Un audit et, selon le contexte, un verrouillage local supplémentaire sont à prévoir avant production.
- L’éviction du stockage, la navigation privée et certains navigateurs peuvent supprimer les informations hors ligne. La synchronisation en arrière-plan lorsque l’application est fermée n’est pas garantie.

## Sécurité

Scrypt avec sel aléatoire, session opaque stockée hachée côté serveur, cookie HttpOnly/SameSite=Lax et Secure en HTTPS. Contrôles de rôle et de périmètre workspace côté serveur, validation Zod, vérification d’origine et en-tête obligatoire sur les mutations. Limitation des tentatives conservée dans PostgreSQL, par adresse IP, par couple compte + IP (un inconnu ne peut pas bloquer le vrai propriétaire d’un compte) et par compte avec un plafond large. Journal d’audit pour les opérations métier majeures. Pas de stockage de mots de passe en clair. Ne pas activer la démonstration sur une base réelle.

Avant production : ajouter une politique de rétention et purge des démos, effectuer un audit indépendant, vérifier les exigences de consentement et protection des données au Bénin, former le coach à la récupération de compte (membres : « Réinitialiser son accès » ; coach : `scripts/reset-coach-password.ts`, aucun e-mail automatique n’existe), configurer une supervision, TLS, secrets et sauvegardes.

## Sauvegarde et restauration

Le script `scripts/backup.mjs` utilise `pg_dump` / `pg_restore` et chiffre chaque archive en AES-256-GCM. Il exige DATABASE_URL et BACKUP_KEY (32 octets base64) ; il ne publie jamais une sauvegarde sous `public/`.

- Sauvegarde manuelle : `node scripts/backup.mjs backup`.
- Restauration destructive sur une **base de recette vide ou dédiée** : définir DATABASE_URL vers cette base, puis `node scripts/backup.mjs restore CHEMIN_ARCHIVE --confirm-restore`.
- Conserver la clé dans un coffre distinct ; sa perte rend les archives irrécupérables.
- Sauvegarde automatique : le workflow `.github/workflows/backup.yml` lance chaque nuit `pg_dump` chiffré sur GitHub Actions (dépôt **privé** obligatoire, secrets `DATABASE_URL` et `BACKUP_KEY`, conservation 30 jours, version `PG_VERSION` à aligner sur celle de Neon). Neon offre en plus sa restauration à un instant donné selon le forfait.
- Planifier hors de l’application des sauvegardes quotidiennes et leur copie chiffrée hors machine, avec une durée de rétention définie. Neon propose également des mécanismes de restauration à configurer selon le forfait.
- Tester périodiquement une restauration isolée et comparer les comptes et montants. La création d’un script n’équivaut pas à une sauvegarde automatique opérationnelle.

## Tests

- `npx tsx --test tests/domain.test.ts` : prix, droits, fin de mois, année bissextile, fuseau, expiration, recettes, CSV et mots de passe.
- `TEST_BASE_URL=http://127.0.0.1:3000 node tests/api.mjs` : parcours API, activation, autorisations, doublons, annulation, isolation et limitation des tentatives. **Uniquement sur une instance de recette avec démonstration activée** ; une nouvelle exécution de la partie connexion peut être limitée pendant 15 minutes, ce qui est attendu.
- Prérequis des tests API et navigateur : `ENABLE_DEMO=true` sur l’instance de recette. Tests unitaires : `npm run test:unit`.
- Installer les navigateurs : `npx playwright install --with-deps chromium firefox`.
- `TEST_BASE_URL=URL_RECETTE node tests/browser.mjs` : suite complète couvrant le **nouvel espace coach (5 onglets, 4 KPIs, pointage 1 clic, anti-doublon, fiche client, relances WhatsApp + indicatif `+229` + expirés, CSV/PDF, présences hors ligne et conflits)** et le **nouvel espace client (4 onglets, réouverture hors ligne, données > 24 h, effacement IndexedDB à la déconnexion)**.
- Firefox : même commande avec `TEST_BROWSER=firefox`.
- `TEST_BASE_URL=URL_RECETTE node tests/persistence.mjs` : fermeture complète du navigateur puis relance hors ligne sur le nouvel espace client, plus détection d’un serveur inaccessible malgré `navigator.onLine=true`.
- Espace client simplifié : vérifier les quatre onglets, les trois états d’abonnement, la réouverture hors ligne, l’absence de barre latérale coach et le reçu. Captures de référence dans `artifacts/mc-*.png`.
- Comptes de test des trois états (démonstration) : `koffi@yirou.test` (actif), `bientot@yirou.test` (J-3), `expire@yirou.test` (expiré). Les deux derniers sont créés par `scripts/seed-states.ts`, qui exige `TEST_BIENTOT_PASSWORD` et `TEST_EXPIRE_PASSWORD` dans `.env` (12 caractères minimum). Aucun mot de passe n’est écrit en dur dans le code livré.
- Résultats réels et limites de recette : `docs/TESTS.md`.
- `npx tsx tests/backup.test.ts` : sauvegarde chiffrée et restauration dans une base temporaire, comparaison des membres, écritures et recettes. Nécessite le droit PostgreSQL de créer une base ; ne pas exécuter sur une instance de production.
- `npm run lint`, `npx next typegen`, `npm exec tsc -- --noEmit --pretty false`, `npm run build`.
- Les tests natifs d’installation sur de vrais iPhone/iPad/Android et les validations Safari/Edge doivent être effectués avant mise en production. Ne pas confondre un viewport mobile automatisé avec un appareil physique.

## Déploiement (Vercel + Neon)

1. Créer la base sur Neon (une base par salle). Copier la chaîne de connexion **poolée** (`-pooler`) pour l’application et la chaîne **directe** pour les migrations et sauvegardes.
2. Depuis votre PC, avec `DATABASE_URL` (connexion directe) dans `.env` : `npm install` puis `npm run db:migrate`.
3. Pousser le code dans un dépôt GitHub **privé**, puis l’importer dans Vercel.
4. Variables d’environnement Vercel : `DATABASE_URL` (poolée), `SETUP_TOKEN` (long, aléatoire), `CRON_SECRET` (long, aléatoire), `ENABLE_DEMO=false`. Ne définissez jamais `ENABLE_DEMO=true` sur une vraie salle.
5. Déployer, puis ouvrir le site, cliquer « Première installation ? Créer le compte coach » et saisir la clé `SETUP_TOKEN`. Retirer ensuite `SETUP_TOKEN` de Vercel.
6. Créer les secrets GitHub `DATABASE_URL` (connexion directe) et `BACKUP_KEY` pour la sauvegarde nocturne, puis lancer une première fois le workflow « Sauvegarde chiffrée quotidienne » à la main pour vérifier.
7. Tester une restauration sur une base vide avant la mise en service (voir « Sauvegarde et restauration »).

## Pointage par QR code

Chaque membre a une carte numérique (son espace, ou sa fiche côté coach) dont le QR contient `YTF:` suivi de son identifiant interne, sans aucune donnée personnelle. Sur la page **Présences** et dans la fenêtre **Enregistrer une présence**, le bouton **Scanner le QR code** ouvre la caméra (arrière de préférence), lit la carte et affiche l’état de l’abonnement ; le coach valide en un geste. La lecture se fait dans le navigateur, sans connexion ; la caméra exige HTTPS (ou `localhost`). Une carte inconnue ou un dossier désactivé affiche un message clair. La recherche par nom, numéro ou code reste disponible. Une douchette USB ou Bluetooth fonctionne aussi dans le champ de recherche.

## Entretien automatique

`vercel.json` programme chaque nuit (03:00 UTC) l’appel de `/api/cron/maintenance`, protégé par `CRON_SECRET`. Il supprime les espaces de démonstration de plus de 24 h (`DEMO_TTL_HOURS`), les sessions expirées, les compteurs de tentatives périmés et les liens d’activation expirés. Les données d’une vraie salle ne sont jamais touchées. Hors Vercel : `npm run maintenance` depuis une tâche planifiée.

## Récupération du compte coach

Aucun e-mail automatique n’existe. Si le coach perd son mot de passe : `COACH_EMAIL=coach@exemple.com NEW_COACH_PASSWORD='un-mot-de-passe-long' npx tsx scripts/reset-coach-password.ts` depuis une machine de confiance avec `DATABASE_URL` configurée. Les anciennes sessions sont fermées.

## Configuration externe non incluse

Pas de push/SMS/WhatsApp automatique, de passerelle de paiement, de récupération d’e-mail automatisée, de tâche de sauvegarde planifiée ni de déploiement commercial définitif. La table de messages et la couche API permettent une extension ultérieure. Les notifications push nécessiteront un fournisseur, des clés VAPID, le consentement et une vraie file d’envoi. Aucune livraison n’est garantie hors ligne.

## Ressources visuelles

Logo original dans `public/logo.svg`. Photographie de salle : Tima Miroshnichenko / Pexels, photo 5327533. Portraits de stock Unsplash utilisés uniquement pour les fiches fictives. Manrope, police libre sous SIL Open Font License, et Lucide (ISC). Les portraits ne représentent pas de véritables membres de la salle.
