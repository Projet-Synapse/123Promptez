import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  normalizeVersion,
  parseChangelog,
  parseGitHubReleaseBody,
} from '@/services/releaseNotes';

describe('normalizeVersion / compareVersions', () => {
  it('retire le préfixe v', () => {
    expect(normalizeVersion('v1.7.18')).toBe('1.7.18');
    expect(normalizeVersion(' 1.7.18 ')).toBe('1.7.18');
  });

  it('compare les versions sémantiquement', () => {
    expect(compareVersions('1.7.18', '1.7.17')).toBeGreaterThan(0);
    expect(compareVersions('1.8.0', '1.7.99')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.7.17', '1.7.17')).toBe(0);
    expect(compareVersions('1.7.16', '1.7.17')).toBeLessThan(0);
  });
});

describe('parseChangelog', () => {
  const md = [
    '# Journal des versions — 123Promptez',
    '',
    'Intro éventuelle.',
    '',
    '## 1.7.18 — 13 décembre 2026',
    '### Simulation — maître du jeu',
    '- Règles de narration et fidélité au personnage',
    '- Anti-répétition renforcée et liste noire de **clichés**',
    '### Roleplay',
    '- Limite de caractères connue du modèle',
    '',
    '## 1.7.17',
    '- Studio IA locale : gestion d’Ollama',
    '- IA locale depuis le mobile',
    '',
    '## 1.7.14',
    '- Modèles locaux Ollama dans le chat',
  ].join('\n');

  it('extrait les entrées dans l’ordre du fichier', () => {
    const entries = parseChangelog(md);
    expect(entries.map(e => e.version)).toEqual(['1.7.18', '1.7.17', '1.7.14']);
  });

  it('préserve la date, les sections et les puces', () => {
    const [first] = parseChangelog(md);
    expect(first.date).toBe('13 décembre 2026');
    expect(first.sections).toHaveLength(2);
    expect(first.sections[0].heading).toBe('Simulation — maître du jeu');
    expect(first.sections[0].items[1]).toBe('Anti-répétition renforcée et liste noire de clichés');
    expect(first.sections[1].heading).toBe('Roleplay');
  });

  it('crée une section « Nouveautés » quand il n’y a pas de sous-titre', () => {
    const second = parseChangelog(md)[1];
    expect(second.version).toBe('1.7.17');
    expect(second.sections[0].heading).toBe('Nouveautés');
    expect(second.sections[0].items).toEqual(['Studio IA locale : gestion d’Ollama', 'IA locale depuis le mobile']);
  });

  it('accepte le préfixe v sur les titres', () => {
    const entries = parseChangelog('## v2.0.0\n- Nouveau moteur');
    expect(entries).toHaveLength(1);
    expect(entries[0].version).toBe('2.0.0');
  });

  it('ignores le texte hors entrées de version', () => {
    const entries = parseChangelog('# Titre\nDu texte libre.\n- puce orpheline\n\n## 1.0.0\n- vraie puce');
    expect(entries).toHaveLength(1);
    // La puce orpheline (avant toute entrée de version) n'est pas rattachée
    expect(entries[0].sections).toHaveLength(1);
    expect(entries[0].sections[0].items).toEqual(['vraie puce']);
  });
});

describe('parseGitHubReleaseBody', () => {
  const body = [
    "## What's Changed",
    '* feat(rp): maître du jeu — règles de narration by @catelyn2332-design in https://github.com/Projet-Synapse/123Promptez/pull/179',
    '* fix(rp): limite de caractères connue du modèle by @catelyn2332-design in https://github.com/Projet-Synapse/123Promptez/pull/184',
    '* chore: version 1.7.18 (188) by @catelyn2332-design in https://github.com/Projet-Synapse/123Promptez/pull/190',
    '* docs: Simulation, l’appli devient maître du jeu by @catelyn2332-design in https://github.com/Projet-Synapse/123Promptez/pull/178',
    '',
    '**Full Changelog**: https://github.com/Projet-Synapse/123Promptez/compare/v1.7.17...v1.7.18',
  ].join('\n');

  it('répartit en Nouveautés / Correctifs / Autres et filtre le bruit', () => {
    const sections = parseGitHubReleaseBody(body);
    expect(sections.map(s => s.heading)).toEqual(['Nouveautés', 'Correctifs', 'Autres changements']);
    expect(sections[0].items).toEqual(['maître du jeu — règles de narration']);
    expect(sections[1].items).toEqual(['limite de caractères connue du modèle']);
    expect(sections[2].items).toEqual(['Simulation, l’appli devient maître du jeu']);
  });

  it('renvoie un tableau vide pour un corps sans puces exploitables', () => {
    expect(parseGitHubReleaseBody("## What's Changed\n* chore: version 1.7.18 (188)\n")).toEqual([]);
    expect(parseGitHubReleaseBody('')).toEqual([]);
  });
});
