# Journal des versions — 123Promptez

Ce fichier alimente l'interface « Nouveautés » de l'application
(Paramètres ▸ À propos, sous le détecteur de mise à jour).

**Maintenance :** préparer l'entrée de la prochaine version ICI AVANT de créer
la release GitHub — le détecteur affichera automatiquement la section
correspondante. Format : `## X.Y.Z` (date optionnelle après un tiret),
sections `###`, puces `-`. À défaut d'entrée, l'appli retombe sur les notes
de la release GitHub (texte auto-généré).

## À venir (non publié)
### Paramètres
- Nouvelles sections dédiées : **Config IA** (authentification), **Instructions IA** (température, prompt système…), **Mémoire IA**, **Compte** (session, synchronisation, export/import)
### Interface
- Mode de thème « **Système** » : suit automatiquement le réglage clair/sombre de l'appareil
- Couleurs personnalisées mémorisées **séparément pour le thème sombre et le thème clair**
### Mises à jour
- Journal des nouveautés affiché sous le détecteur de mise à jour

## 1.7.18
### Simulation — maître du jeu
- Règles de narration et fidélité au personnage : le modèle reste dans son rôle et suit le ton de la scène
- Anti-répétition renforcée et liste noire de clichés configurable
- Réécriture anti-clichés sans citer les tournures à éviter
### Roleplay
- Limite de caractères connue du modèle : réponses coupées en fin de phrase
- Correction du marqueur « tronqué dans l'historique » imité par le modèle

## 1.7.17
### IA locale
- **Studio IA locale** : gérez vos modèles Ollama dans l'appli — modèles installés, téléchargement avec progression, suppression, création d'un modèle personnalisé (personnalité gravée)
### Roleplay
- Badges de nouveautés (inventaire, messages, compétences) et état du monde consolidé chaque tour
- IA locale utilisable depuis le mobile (renvoi vers le PC du réseau + aide à la configuration)
- Requêtes 3,8× plus rapides : instructions stables en tête (cache moteur), modèle local gardé chargé 30 minutes

## 1.7.14
### IA locale
- Modèles locaux Ollama dans le chat (sans quota) : découverte automatique, appel direct en streaming, test depuis les Paramètres
