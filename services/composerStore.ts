// Texte du composeur de message, hors de l'état de l'écran de conversation.
//
// Avant : `input` était un useState de ChatScreen. Chaque frappe re-rendait tout
// l'écran, donc toutes les bulles (Markdown, personnages présents, etc.) : sur une
// longue conversation, la saisie devenait très lente.
// Maintenant : seul le champ (et ce qui dépend du texte : compteur, bouton Envoyer)
// s'abonne au store ; l'écran lit la valeur au moment de l'envoi sans se re-rendre.

type Listener = () => void;

let current = '';
const listeners = new Set<Listener>();

export const composerStore = {
  get(): string {
    return current;
  },
  set(next: string | ((prev: string) => string)): void {
    const value = typeof next === 'function' ? next(current) : next;
    if (value === current) return;
    current = value;
    listeners.forEach((l) => l());
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  listenerCount(): number {
    return listeners.size;
  },
};
