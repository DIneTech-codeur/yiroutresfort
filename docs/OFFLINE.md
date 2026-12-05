# PWA et protocole Offline First

## Ressources

`public/sw.js` met en cache seulement la coquille HTML de `/`, les chunks Next.js publics, la police, les icônes et images de démonstration. Il refuse d’intercepter les mutations, les requêtes RSC et toutes les URL `/api/`. Lors de l’installation il télécharge également les scripts/styles référencés par l’HTML, afin de couvrir le premier chargement avant la prise de contrôle du service worker. Les navigations utilisent le réseau puis la coquille en secours ; les ressources versionnées utilisent le cache en priorité.

L’HTML ne contient ni nom de membre ni données financières : l’interface appelle l’API authentifiée après son ouverture.

## IndexedDB

Base `yirou-private-v1`, magasins `private` et `pending`.

- `private/snapshot` : dernier instantané complet autorisé pour le seul utilisateur courant, avec `syncedAt` et `user.id`. Le membre reçoit uniquement son dossier ; le coach reçoit son propre workspace.
- `pending` : opérations de présence uniquement, identifiées par UUID, avec utilisateur, membre, heure originale et éventuelle erreur serveur.
- Un changement de compte remplace l’instantané et efface les opérations du compte précédent. La déconnexion efface les deux magasins.

Ne jamais ajouter de mot de passe, clé d’administration ou ensemble de dossiers non autorisés dans ces magasins. La protection repose sur l’origine du navigateur et la sécurité du terminal, pas sur un chiffrement local avec secret utilisateur.

## Réconciliation

1. Tester `/api/health` avec un délai maximal. La vérification se fait au retour réseau, à la reprise, à la demande, toutes les 60 secondes en ligne et toutes les 15 secondes hors ligne. Ce dernier contrôle fonctionne même si le navigateur omet l’événement de retour réseau.
2. Récupérer le dossier correspondant à la session serveur.
3. Vérifier l’identité avant toute réémission.
4. Pour chaque présence locale, renvoyer le même UUID et l’heure originale.
5. Le serveur vérifie la validité à l’heure déclarée, l’absence d’annulation, l’état du membre et une ancienneté maximum de 24 h. Il verrouille le dossier pendant l’écriture, contrôle les doublons et enregistre l’audit.
6. En cas de succès, retirer l’opération locale. En cas de conflit métier, conserver l’opération et son erreur. En cas d’erreur réseau, interrompre la tentative sans prétendre que l’opération est validée.
7. Relire l’instantané serveur après réémission et mettre à jour `syncedAt`.

Les paiements, activations et renouvellements ne sont jamais fabriqués localement. Aucune modification de donnée financière hors ligne n’est autorisée. Le statut local reste indicatif, même si une date de fin n’est pas dépassée.

## Installation

HTTPS est requis (exception de développement localhost). Android Chrome/Edge : menu Installer ou invite du navigateur. iOS/iPadOS Safari : Partager → Sur l’écran d’accueil. macOS Safari compatible : Fichier → Ajouter au Dock. Ordinateur Chrome/Edge : icône d’installation. Firefox desktop ne propose pas la même installation native ; la navigation web reste disponible. Une invite automatique peut être absente selon la politique du navigateur, une installation préexistante ou l’ouverture dans un navigateur intégré.

Une première connexion et synchronisation sont indispensables. Le mode avion avant la toute première ouverture ne peut pas fonctionner. Les cookies et le stockage doivent être autorisés. Le cache et IndexedDB peuvent être évincés ; l’appareil n’est jamais une sauvegarde de la base serveur.

## Scénario manuel de recette sur téléphone

1. Ouvrir la vraie URL HTTPS dans le navigateur du téléphone, pas dans une webview intégrée de messagerie.
2. Activer un compte fictif, vérifier que seul ce membre apparaît, ouvrir paiements, présences, progression.
3. Attendre « Tout est synchronisé », puis installer la PWA.
4. Activer le mode avion, fermer l’application et la rouvrir depuis son icône.
5. Vérifier l’accès aux informations déjà synchronisées et la date affichée. Aucun nouveau paiement ne doit pouvoir être créé.
6. Pendant cette période, depuis le compte coach sur un autre appareil, modifier l’abonnement ou ajouter une présence.
7. Rétablir le réseau et vérifier les nouvelles informations avec « Synchroniser maintenant ».
8. Répéter une tentative d’entrée hors ligne côté coach, annuler son abonnement depuis un autre appareil, puis vérifier le conflit à la reconnexion.
9. Tester une copie vieille de plus de 24 h : avertissement visible, aucune nouvelle présence locale acceptée.
10. Se déconnecter hors ligne. Rouvrir l’application : le profil doit avoir disparu. Reconnecter le réseau pour terminer l’invalidation de session.

Les automatisations couvrent les mécanismes dans un navigateur contrôlé. Les comportements d’éviction, l’installation native et le cycle de vie iOS nécessitent encore des essais sur appareils réels. Les push, le SMS et la synchronisation lorsque l’application reste entièrement fermée ne sont pas promis.
