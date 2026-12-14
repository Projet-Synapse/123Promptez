# Paramètres généraux

Paramètres ▸ **Paramètres généraux** (première section, icône « réglages »).

## Langue de l'application

Déplacée depuis l'ancienne section « Interface » (devenue **Apparence** : thème et couleurs).
La langue est mémorisée sur l'appareil (`AsyncStorage`, clé `@123promptez/app_language`),
comme le thème. Avant, elle n'était pas enregistrée et repartait sur « Français » à chaque
lancement ; sans valeur enregistrée, le défaut reste « fr ». En roleplay, elle fixe la langue
de la narration (voir `rp-maitre-du-jeu.md`).

## Groupe « Interface »

Réglages des actions de l'interface, enregistrés dans le profil (`profile.general`,
synchronisé via `user_app_data`, `data_type = 'profile'`) :

| Réglage | Clé | Défaut | Effet |
|---|---|---|---|
| Défilement automatique pendant les réponses de l'IA | `autoScroll` | activé | Activé : le chat suit le texte en streaming et chaque nouvelle réponse, si l'on est déjà en bas (comportement historique). Désactivé : l'écran reste à la position de lecture ; quand du texte arrive plus bas, un bouton flottant « ↓ Nouveau message » permet d'y descendre. |
| Descendre en bas à l'envoi de mon message | `scrollOnSend` | activé | Après l'envoi de son propre message, le chat descend pour l'afficher. |

Le changement de conversation ramène toujours en bas. S'applique au chat normal et au
roleplay, sur mobile, desktop et web (même écran `app/(tabs)/chat.tsx`).

Code : `services/generalSettings.ts` (fonctions pures, testées dans
`tests/generalSettings.test.ts`), `contexts/ProfileContext.tsx` (`getGeneralSettings`).
Ajouter les futurs réglages d'interface dans ce groupe.
