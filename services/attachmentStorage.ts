// services/attachmentStorage.ts — stockage privé local des pièces jointes
//
// Les images et textes extraits restent sur CET appareil (IndexedDB sur
// web / Electron, documentDirectory sur Android). Les messages synchronisés
// dans Supabase (workspaces) ne contiennent jamais de base64 — uniquement
// des références légères { id, kind, name, mimeType, size }.

export interface StoredChatAttachment {
  id: string;
  kind: 'image' | 'file';
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string;
  extractedText?: string;
}

export interface AttachmentStorageBackend {
  put: (item: StoredChatAttachment) => Promise<void>;
  get: (id: string) => Promise<StoredChatAttachment | null>;
  remove: (id: string) => Promise<void>;
}

const IDB_NAME = '123promptez-chat-attachments';
const IDB_STORE = 'attachments';
const NATIVE_DIR = '123promptez-attachments';

const memCache = new Map<string, StoredChatAttachment>();

export function newAttachmentId(now = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return 'att_' + now.toString(36) + '_' + rand;
}

function memoryBackend(): AttachmentStorageBackend {
  const store = new Map<string, StoredChatAttachment>();
  return {
    put: async (item) => { store.set(item.id, item); },
    get: async (id) => store.get(id) ?? null,
    remove: async (id) => { store.delete(id); },
  };
}

function openIdb(): Promise<IDBDatabase | null> {
  try {
    const idb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
    if (!idb) return Promise.resolve(null);
    return new Promise((resolve) => {
      const req = idb.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  } catch {
    return Promise.resolve(null);
  }
}

async function idbBackend(): Promise<AttachmentStorageBackend | null> {
  const db = await openIdb();
  if (!db) return null;
  return {
    put: (item) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Erreur IndexedDB'));
      }),
    get: (id) =>
      new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(id);
        req.onsuccess = () => resolve((req.result as StoredChatAttachment | undefined) ?? null);
        req.onerror = () => resolve(null);
      }),
    remove: (id) =>
      new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      }),
  };
}

async function nativeBackend(): Promise<AttachmentStorageBackend | null> {
  try {
    const FileSystem = await import('expo-file-system');
    const base = FileSystem.documentDirectory;
    if (!base) return null;
    const dir = base + NATIVE_DIR + '/';
    const ensureDir = async () => {
      const info = await FileSystem.getInfoAsync(dir);
      if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    };
    const pathOf = (id: string) => dir + id.replace(/[^a-zA-Z0-9_-]/g, '_') + '.json';
    return {
      put: async (item) => {
        await ensureDir();
        await FileSystem.writeAsStringAsync(pathOf(item.id), JSON.stringify(item));
      },
      get: async (id) => {
        try {
          const text = await FileSystem.readAsStringAsync(pathOf(id));
          return JSON.parse(text) as StoredChatAttachment;
        } catch {
          return null;
        }
      },
      remove: async (id) => {
        try {
          await FileSystem.deleteAsync(pathOf(id), { idempotent: true });
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return null;
  }
}

let backendPromise: Promise<AttachmentStorageBackend> | null = null;

function getBackend(): Promise<AttachmentStorageBackend> {
  if (!backendPromise) {
    backendPromise = (async () => {
      const idb = await idbBackend();
      if (idb) return idb;
      const native = await nativeBackend();
      if (native) return native;
      return memoryBackend();
    })();
  }
  return backendPromise;
}

export function setAttachmentStorageBackendForTests(next: AttachmentStorageBackend | null): void {
  memCache.clear();
  backendPromise = next ? Promise.resolve(next) : null;
}

export async function saveChatAttachment(item: StoredChatAttachment): Promise<void> {
  memCache.set(item.id, item);
  const b = await getBackend();
  await b.put(item);
}

export async function loadChatAttachment(id: string): Promise<StoredChatAttachment | null> {
  const cached = memCache.get(id);
  if (cached) return cached;
  const b = await getBackend();
  const loaded = await b.get(id);
  if (loaded) memCache.set(id, loaded);
  return loaded;
}

export function getCachedChatAttachment(id: string): StoredChatAttachment | null {
  return memCache.get(id) ?? null;
}

export async function deleteChatAttachment(id: string): Promise<void> {
  memCache.delete(id);
  const b = await getBackend();
  await b.remove(id);
}
