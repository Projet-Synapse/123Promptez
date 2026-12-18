import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { emptySimulationMemory, emptyMemoryItem, mergeMemoryItems, normalizeSimulationMemory } from '@/types/simulationMemory';
import { normalizeSimulationData, emptySimulationData } from '@/types/simulation';
import { applyManualMemoryEdit, keepMemoryAvatars } from '@/services/simulationMemory';
import { avatarFromPickedAsset, centerSquareCrop, isOversizedAvatar, isPersistentImageUri, AVATAR_SIZE } from '@/services/avatarImage';
vi.mock('@/template', () => ({ getSupabaseClient: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: any) => o.web ?? o.default } }));

const PHOTO = 'data:image/jpeg;base64,' + 'QUJD'.repeat(50);

function withCharacter() {
  const mem = emptySimulationMemory({ characters: [emptyMemoryItem({ name: 'Homelander' })] });
  return { mem, id: mem.characters[0].id };
}

describe('photo de profil des personnages — cycle de vie', () => {
  it('édition manuelle : la photo est enregistrée et la fiche marquée modifiée', () => {
    const { mem, id } = withCharacter();
    const next = applyManualMemoryEdit(mem, 'characters', id, { avatarUri: PHOTO });
    expect(next.characters[0].avatarUri).toBe(PHOTO);
    expect(next.characters[0].userEdited).toBe(true);
  });

  it('édition d’un autre champ : la photo est conservée ; « Retirer » l’efface', () => {
    const { mem, id } = withCharacter();
    let next = applyManualMemoryEdit(mem, 'characters', id, { avatarUri: PHOTO });
    next = applyManualMemoryEdit(next, 'characters', id, { age: '40' });
    expect(next.characters[0].avatarUri).toBe(PHOTO);
    next = applyManualMemoryEdit(next, 'characters', id, { avatarUri: null });
    expect(next.characters[0].avatarUri).toBeUndefined();
  });

  it('normalisation et rechargement : une grosse data URL n’est ni filtrée ni tronquée', () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(3_000_000);
    const { mem, id } = withCharacter();
    const edited = applyManualMemoryEdit(mem, 'characters', id, { avatarUri: big });
    const sim = normalizeSimulationData(JSON.parse(JSON.stringify({ ...emptySimulationData(), memory: edited })));
    expect(sim.memory.characters[0].avatarUri).toBe(big);
    const n = normalizeSimulationMemory(JSON.parse(JSON.stringify(edited)));
    expect(n.characters[0].avatarUri?.length).toBe(big.length);
  });

  it('fusion de la mémoire automatique : l’IA n’écrase ni ne perd la photo', () => {
    const { mem, id } = withCharacter();
    const edited = applyManualMemoryEdit(mem, 'characters', id, { avatarUri: PHOTO });
    const merged = mergeMemoryItems(edited.characters, [emptyMemoryItem({ name: 'Homelander', summary: 'Nouveau résumé', avatarUri: 'data:image/png;base64,ZZ' })]);
    expect(merged[0].avatarUri).toBe(PHOTO);
    const auto = emptySimulationMemory({ characters: [emptyMemoryItem({ name: 'Homelander', avatarUri: PHOTO })] });
    expect(mergeMemoryItems(auto.characters, [emptyMemoryItem({ name: 'Homelander', summary: 'x' })])[0].avatarUri).toBe(PHOTO);
  });

  it('passe mémoire terminée après un import de photo : la photo de l’état le plus récent est conservée', () => {
    const { mem, id } = withCharacter();
    const resultOfPass = mem; // partie de l'état sans photo
    const latest = applyManualMemoryEdit(mem, 'characters', id, { avatarUri: PHOTO });
    expect(keepMemoryAvatars(resultOfPass, latest).characters[0].avatarUri).toBe(PHOTO);
    // Retrait pendant la passe : respecté aussi
    expect(keepMemoryAvatars(latest, mem).characters[0].avatarUri).toBeUndefined();
    // Rien de changé : même objet
    expect(keepMemoryAvatars(latest, latest)).toBe(latest);
  });
});

describe('photo choisie → format persistant et léger', () => {
  it('réduit via le manipulateur et renvoie une data URL JPEG', async () => {
    const calls: any[] = [];
    const manipulate = async (uri: string, actions: any[], opts: any) => { calls.push({ uri, actions, opts }); return { base64: 'SMALL' }; };
    const out = await avatarFromPickedAsset({ uri: 'blob:http://localhost/abc', base64: 'BIGBIGBIG', mimeType: 'image/png', width: 4000, height: 3000 }, manipulate);
    expect(out).toBe('data:image/jpeg;base64,SMALL');
    expect(calls[0].uri).toBe('data:image/png;base64,BIGBIGBIG');
    expect(calls[0].actions[0].crop).toEqual({ originX: 500, originY: 0, width: 3000, height: 3000 });
    expect(calls[0].actions[1].resize).toEqual({ width: AVATAR_SIZE });
    expect(calls[0].opts.base64).toBe(true);
  });

  it('sans base64 (URI temporaire) : on retraite l’URI, jamais de blob:/file:// enregistré si échec', async () => {
    const ok = async () => ({ base64: 'OK' });
    expect(await avatarFromPickedAsset({ uri: 'file:///cache/ImagePicker/x.jpg' }, ok)).toBe('data:image/jpeg;base64,OK');
    const fail = async () => { throw new Error('illisible'); };
    expect(await avatarFromPickedAsset({ uri: 'blob:http://localhost/abc' }, fail)).toBeUndefined();
    expect(await avatarFromPickedAsset({ uri: 'content://media/1' }, fail)).toBeUndefined();
    // Repli : une data URL déjà persistante est gardée si la réduction échoue
    expect(await avatarFromPickedAsset({ uri: 'x', base64: 'AAAA', mimeType: 'image/jpeg' }, fail)).toBe('data:image/jpeg;base64,AAAA');
  });

  it('anciennes photos : détection des URI temporaires et des photos trop lourdes', () => {
    expect(isPersistentImageUri('data:image/png;base64,AAAA')).toBe(true);
    expect(isPersistentImageUri('blob:http://x')).toBe(false);
    expect(isPersistentImageUri('file:///data/cache/x.jpg')).toBe(false);
    expect(isOversizedAvatar('data:image/jpeg;base64,' + 'A'.repeat(500_000))).toBe(true);
    expect(isOversizedAvatar(PHOTO)).toBe(false);
    expect(centerSquareCrop(100, 100)).toBeNull();
  });

  it('sélecteurs : mémoire et persona passent par avatarFromPickedAsset', () => {
    for (const f of ['components/feature/SimulationMemoryScreen.tsx', 'components/feature/SimulationSetupScreen.tsx']) {
      const src = fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
      expect(src).toContain('await avatarFromPickedAsset(asset)');
      expect(src).not.toContain(': asset.uri;');
    }
  });

  it('bulles : un personnage du monde sans photo ne masque pas la photo de la fiche mémoire', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../components/feature/ChatBubble.tsx'), 'utf8');
    expect(src).toContain('hits.find((c) => !!c.avatarUri) ?? hits[0]');
  });
});
