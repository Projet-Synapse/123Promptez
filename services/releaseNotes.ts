// Journal des nouveautés affiché sous le détecteur de mise à jour
// (Paramètres ▸ À propos ▸ « Nouveautés »).
//
// Sources, par ordre de priorité :
//  1. CHANGELOG.md (CDN raw de GitHub : pas de rate limit, textes FR maîtrisés) ;
//  2. corps de la release GitHub correspondante (auto-généré, bruit filtré).
//
// Les fonctions d'analyse sont pures et testées par tests/releaseNotes.test.ts.
const GITHUB_REPO = 'Projet-Synapse/123Promptez';
const RAW_CHANGELOG_URL = 'https://raw.githubusercontent.com/Projet-Synapse/123Promptez/main/CHANGELOG.md';
const RELEASES_URL = 'https://github.com/Projet-Synapse/123Promptez/releases';

export interface ReleaseNoteSection {
  heading: string;
  items: string[];
}

export interface ReleaseNotesEntry {
  version: string;
  date?: string;
  sections: ReleaseNoteSection[];
}

export interface ReleaseNotesResult {
  source: 'changelog' | 'github' | 'none';
  /** De la version la plus récente à la plus ancienne. */
  entries: ReleaseNotesEntry[];
  url?: string;
}

export function normalizeVersion(v: string): string {
  return (v ?? '').trim().replace(/^v/i, '');
}

/** Comparaison sémantique simple : renvoie > 0 si a est plus récent que b. */
export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a).split('.').map(Number);
  const pb = normalizeVersion(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

function cleanInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1') // gras markdown
    .replace(/`([^`]+)`/g, '$1') // code inline
    .trim();
}

function stripConventionalPrefix(text: string): string {
  return text.replace(/^(feat|fix|chore|docs|perf|refactor|ci|test)(\([^)]*\))?!?:\s*/i, '');
}

const RELEASE_NOISE = [
  /^chore:\s*version/i,
  /^merge pull request/i,
  /^full changelog/i,
  /^bump /i,
];

/**
 * Extrait toutes les entrées d'un CHANGELOG.md (entrées « ## 1.2.3 — date »,
 * sections « ### Titre », puces « - … »). L'ordre du fichier est conservé.
 */
export function parseChangelog(markdown: string): ReleaseNotesEntry[] {
  const entries: ReleaseNotesEntry[] = [];
  let current: ReleaseNotesEntry | null = null;
  let section: ReleaseNoteSection | null = null;

  const closeSection = () => {
    if (current && section && section.items.length > 0) current.sections.push(section);
    section = null;
  };

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    const versionHeading = /^#{2,3}\s+v?(\d+\.\d+\.\d+)(?:\s*[—–-]\s*(.+))?$/i.exec(line);
    if (versionHeading) {
      closeSection();
      current = {
        version: versionHeading[1],
        date: versionHeading[2]?.trim() || undefined,
        sections: [],
      };
      entries.push(current);
      continue;
    }
    if (!current) continue;

    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      // Un titre de niveau 1-2 non numérique (ex. titre du document) ferme l'entrée.
      if (level <= 2) {
        closeSection();
        current = null;
        continue;
      }
      closeSection();
      section = { heading: cleanInline(heading[2]), items: [] };
      continue;
    }

    const bullet = /^\s*[-*•]\s+(.+)$/.exec(rawLine);
    if (bullet) {
      if (!section) section = { heading: 'Nouveautés', items: [] };
      section.items.push(cleanInline(bullet[1]));
    }
  }
  closeSection();
  return entries;
}

/**
 * Corps de release GitHub (format auto-généré « * titre by @user in url »)
 * → sections FR. Filtre le bruit de CI (chore version, merges, liens compare)
 * et répartit en Nouveautés / Correctifs / Autres d'après le préfixe conventional.
 */
export function parseGitHubReleaseBody(body: string): ReleaseNoteSection[] {
  const items: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const bullet = /^\s*[*-]\s+(.+)$/.exec(line);
    if (!bullet) continue;
    const raw = bullet[1]
      .replace(/\s+by\s+@[\w-]+\s+in\s+https?:\/\/\S+$/i, '') // trailer « by @user in … »
      .trim();
    if (!raw || RELEASE_NOISE.some(p => p.test(raw))) continue;
    items.push(raw);
  }

  const isFeat = (i: string) => /^feat(\(|:|\s)/i.test(i);
  const isFix = (i: string) => /^fix(\(|:|\s)/i.test(i);
  const features = items.filter(isFeat).map(stripConventionalPrefix);
  const fixes = items.filter(isFix).map(stripConventionalPrefix);
  const rest = items.filter(i => !isFeat(i) && !isFix(i)).map(stripConventionalPrefix);

  const sections: ReleaseNoteSection[] = [];
  if (features.length) sections.push({ heading: 'Nouveautés', items: features });
  if (fixes.length) sections.push({ heading: 'Correctifs', items: fixes });
  if (rest.length) sections.push({ heading: 'Autres changements', items: rest });
  return sections;
}

let changelogCache: { at: number; entries: ReleaseNotesEntry[] } | null = null;
const CHANGELOG_CACHE_MS = 5 * 60 * 1000;

/**
 * Notes à afficher pour une mise à jour détectée : toutes les entrées du
 * CHANGELOG comprises entre currentVersion et latestVersion (3 max), sinon
 * le corps de la release GitHub. Ne lève jamais — renvoie source 'none'.
 */
export async function fetchReleaseNotes(currentVersion: string, latestVersion: string): Promise<ReleaseNotesResult> {
  const current = normalizeVersion(currentVersion);
  const latest = normalizeVersion(latestVersion);

  // 1) CHANGELOG.md — CDN raw, cache 5 min pour éviter de re-télécharger à chaque rendu.
  const now = Date.now();
  if (!changelogCache || now - changelogCache.at > CHANGELOG_CACHE_MS) {
    const previous = changelogCache?.entries ?? [];
    try {
      const res = await fetch(RAW_CHANGELOG_URL);
      changelogCache = { at: now, entries: res.ok ? parseChangelog(await res.text()) : previous };
    } catch {
      changelogCache = { at: now, entries: previous };
    }
  }
  const newerEntries = changelogCache.entries
    .filter(e => compareVersions(e.version, current) > 0)
    .slice(0, 3);
  if (newerEntries.length > 0) {
    return { source: 'changelog', entries: newerEntries };
  }

  // 2) Notes de la release GitHub correspondante.
  if (compareVersions(latest, current) > 0) {
    try {
      const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/tags/v${latest}`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        const release = await res.json();
        const sections = parseGitHubReleaseBody(String(release.body ?? ''));
        if (sections.length > 0) {
          return { source: 'github', url: release.html_url, entries: [{ version: latest, sections }] };
        }
      }
    } catch {
      // hors ligne / rate limit → source 'none'
    }
  }

  return { source: 'none', entries: [], url: RELEASES_URL };
}
