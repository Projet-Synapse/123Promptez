// Paramètres généraux (Paramètres ▸ Paramètres généraux).
// Fonctions pures : normalisation du réglage enregistré dans le profil
// (synchronisé) et décision de défilement du chat, testables sans React.

export interface GeneralSettings {
  /** Le chat suit le texte de l'IA (streaming, nouvelle réponse). Désactivé : l'écran reste à la position de lecture. */
  autoScroll: boolean;
  /** Défilement vers le bas à l'envoi de son propre message. */
  scrollOnSend: boolean;
}

export const DEFAULT_GENERAL_SETTINGS: GeneralSettings = {
  autoScroll: true,
  scrollOnSend: true,
};

export function normalizeGeneralSettings(raw: unknown): GeneralSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    autoScroll: typeof r.autoScroll === 'boolean' ? r.autoScroll : DEFAULT_GENERAL_SETTINGS.autoScroll,
    scrollOnSend: typeof r.scrollOnSend === 'boolean' ? r.scrollOnSend : DEFAULT_GENERAL_SETTINGS.scrollOnSend,
  };
}

export type ChatScrollAction = 'force' | 'follow' | 'none';

/**
 * Que faire quand la conversation affichée change (nouveau message, texte en streaming…) :
 * - 'force'  : aller en bas quoi qu'il arrive (changement de conversation, envoi de son message si scrollOnSend) ;
 * - 'follow' : aller en bas seulement si on y est déjà (comportement historique) ;
 * - 'none'   : ne pas bouger (défilement automatique désactivé).
 */
export function chatScrollAction(input: {
  switchedConversation: boolean;
  userJustSent: boolean;
  settings: GeneralSettings;
}): ChatScrollAction {
  if (input.switchedConversation) return 'force';
  if (input.userJustSent) return input.settings.scrollOnSend ? 'force' : (input.settings.autoScroll ? 'follow' : 'none');
  return input.settings.autoScroll ? 'follow' : 'none';
}

/** Distance (px) en dessous de laquelle on considère être « en bas » du chat. */
export const NEAR_BOTTOM_PX = 140;

export function isNearBottom(offsetY: number, viewportHeight: number, contentHeight: number): boolean {
  return offsetY + viewportHeight >= contentHeight - NEAR_BOTTOM_PX;
}
