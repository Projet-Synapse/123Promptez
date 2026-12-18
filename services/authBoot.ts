// Décision d'affichage au démarrage : chargement / connexion / application.
// Module pur (testable sans React Native).

export type AuthBootView = 'loading' | 'login' | 'app';

/**
 * - Tant que la restauration initiale de la session n'est pas terminée : chargement,
 *   jamais le formulaire de connexion.
 * - Vérification terminée sans utilisateur : connexion.
 * - Utilisateur présent : application.
 */
export function authBootView(s: { initialized: boolean; loading: boolean; hasUser: boolean }): AuthBootView {
  if (!s.initialized || s.loading) return 'loading';
  return s.hasUser ? 'app' : 'login';
}

/** Délai de sécurité : au-delà, on débloque l'interface même si la lecture de session n'a pas répondu. */
export const AUTH_BOOT_TIMEOUT_MS = 8000;
