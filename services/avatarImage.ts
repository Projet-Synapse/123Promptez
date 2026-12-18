// avatarImage — photo de profil (personnages de la mémoire, persona, icône du monde).
//
// Avant : la photo était enregistrée telle que renvoyée par le sélecteur
// d'images. Sur PC / web (et donc l'appli Windows), le sélecteur ne recadre ni
// ne compresse : une photo de téléphone (3 à 10 Mo) devenait une data URL de
// plusieurs Mo dans les données synchronisées. Et quand le sélecteur ne
// fournissait pas de base64, on enregistrait une URI temporaire (blob:,
// file://…/cache, content://) qui disparaît au redémarrage ou ne vaut rien sur
// un autre appareil.
//
// Désormais : recadrage carré centré, réduction à AVATAR_SIZE px, JPEG léger,
// toujours sous forme de data URL (persistante, synchronisable). Si le
// retraitement échoue, on ne garde que ce qui est déjà une data URL.

export const AVATAR_SIZE = 256;
export const AVATAR_QUALITY = 0.8;
/** Au-delà, une ancienne photo (enregistrée avant la réduction) est jugée trop lourde : ~300 Ko. */
export const AVATAR_MAX_STORED_CHARS = 400_000;

export interface PickedImageAsset {
  uri?: string | null;
  base64?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
}

export function isPersistentImageUri(uri: unknown): boolean {
  return typeof uri === 'string' && /^data:image\/[a-z0-9.+-]+[;,]/i.test(uri.trim());
}

/** Source à retraiter : data URL du base64 fourni, sinon l'URI (temporaire ou non). */
export function pickedImageSource(asset: PickedImageAsset): string | undefined {
  if (asset.base64) return 'data:' + (asset.mimeType || 'image/jpeg') + ';base64,' + asset.base64;
  const uri = String(asset.uri ?? '').trim();
  return uri || undefined;
}

/** Recadrage carré centré (si les dimensions sont connues). */
export function centerSquareCrop(width?: number | null, height?: number | null): { originX: number; originY: number; width: number; height: number } | null {
  const w = Number(width), h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 || w === h) return null;
  const side = Math.min(w, h);
  return { originX: Math.floor((w - side) / 2), originY: Math.floor((h - side) / 2), width: side, height: side };
}

type Manipulate = (uri: string, actions: any[], opts: any) => Promise<{ base64?: string }>;

async function defaultManipulate(): Promise<Manipulate> {
  const m = await import('expo-image-manipulator');
  return (uri, actions, opts) => m.manipulateAsync(uri, actions, { ...opts, format: m.SaveFormat.JPEG });
}

/** Réduit une image en avatar JPEG léger (data URL). Renvoie undefined si impossible. */
export async function shrinkToAvatar(source: string, dims?: { width?: number | null; height?: number | null }, manipulate?: Manipulate): Promise<string | undefined> {
  try {
    const fn = manipulate ?? (await defaultManipulate());
    const crop = centerSquareCrop(dims?.width, dims?.height);
    const actions: any[] = [];
    if (crop) actions.push({ crop });
    const landscape = !dims?.width || !dims?.height || Number(dims.width) >= Number(dims.height);
    actions.push({ resize: landscape ? { width: AVATAR_SIZE } : { height: AVATAR_SIZE } });
    const out = await fn(source, actions, { compress: AVATAR_QUALITY, base64: true });
    if (out?.base64) return 'data:image/jpeg;base64,' + out.base64;
  } catch {
    // repli ci-dessous
  }
  return undefined;
}

/** Photo choisie → data URL persistante et légère. Jamais d'URI temporaire. */
export async function avatarFromPickedAsset(asset: PickedImageAsset, manipulate?: Manipulate): Promise<string | undefined> {
  const source = pickedImageSource(asset);
  if (!source) return undefined;
  const small = await shrinkToAvatar(source, { width: asset.width, height: asset.height }, manipulate);
  if (small) return small;
  return isPersistentImageUri(source) ? source : undefined;
}

/** Ancienne photo trop lourde (enregistrée en pleine taille) : à réduire. */
export function isOversizedAvatar(uri: unknown): boolean {
  return isPersistentImageUri(uri) && String(uri).length > AVATAR_MAX_STORED_CHARS;
}
