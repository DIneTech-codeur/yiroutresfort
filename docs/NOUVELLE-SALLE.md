# Créer l'application d'une nouvelle salle

Chaque salle a sa propre copie : son dépôt GitHub, sa base Neon, son projet Vercel et son compte coach. Rien n'est partagé entre deux salles.

## 1. Copier le projet

1. Dupliquer le dossier du projet (sans `node_modules`, `.next`, `.env`).
2. Créer un nouveau dépôt GitHub **privé** pour la salle.

## 2. Personnaliser (rechercher / remplacer dans tout le projet)

| Rechercher | Remplacer par |
| --- | --- |
| `Yirou Très Fort` | le nom de la salle |
| `YIROU` et `TRÈS FORT` | le nom en majuscules (écran de connexion) |
| `YTF-` | un préfixe de 3 lettres pour les codes membres |
| `yirou-` (noms de fichiers de sauvegarde et d'export CSV) | un préfixe de la salle |

À remplacer aussi à la main :

- `public/logo.svg`, `public/icon-192.png`, `public/icon-512.png` : logo et icônes de l'application installable.
- `public/images/gym-hero.jpg` : photo de la salle (respecter la licence de la photo).
- `public/manifest.webmanifest` : nom et couleurs.
- `src/lib/domain.ts` (`DEFAULT_PLANS`) : formules et tarifs de départ. Le coach peut ensuite les modifier dans l'application.
- `src/app/globals.css` : couleurs si la salle veut une autre identité.
- `src/db/schema.ts` : valeur par défaut du nom de salle (`workspaces.name`).
- Numéro WhatsApp et indicatif pays : `normalizeWhatsAppPhone` utilise `229` (Bénin) par défaut dans `src/lib/domain.ts`.

## 3. Nouvelle base et nouveau déploiement

Suivre la section « Déploiement (Vercel + Neon) » du `README.md` avec de **nouveaux** `SETUP_TOKEN`, `CRON_SECRET` et `BACKUP_KEY` pour cette salle. Ne jamais réutiliser la base ni les secrets d'une autre salle.

## 4. Avant la remise au coach

- Créer le compte coach, ajouter un membre test, activer son espace avec son numéro et vérifier la connexion.
- Tester « Réinitialiser son accès » sur ce membre.
- Lancer la sauvegarde à la main et tester une restauration sur une base vide.
- Installer l'application sur le téléphone du coach (Ajouter à l'écran d'accueil) et tester le pointage hors ligne.
