import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { authBootView, AUTH_BOOT_TIMEOUT_MS } from '@/services/authBoot';

describe('démarrage : affichage connexion / chargement', () => {
  it('tant que la session n’est pas restaurée : chargement, jamais connexion', () => {
    expect(authBootView({ initialized: false, loading: true, hasUser: false })).toBe('loading');
    expect(authBootView({ initialized: false, loading: false, hasUser: false })).toBe('loading');
    expect(authBootView({ initialized: true, loading: true, hasUser: false })).toBe('loading');
  });
  it('vérification terminée sans utilisateur : connexion', () => {
    expect(authBootView({ initialized: true, loading: false, hasUser: false })).toBe('login');
  });
  it('utilisateur restauré : application (pas de formulaire)', () => {
    expect(authBootView({ initialized: true, loading: false, hasUser: true })).toBe('app');
    expect(authBootView({ initialized: false, loading: true, hasUser: true })).toBe('loading');
  });
  it('séquence de démarrage d’une session enregistrée : chargement puis application', () => {
    const seq = [
      { initialized: false, loading: true, hasUser: false },
      { initialized: true, loading: false, hasUser: true },
    ].map(authBootView);
    expect(seq).toEqual(['loading', 'app']);
  });
  it('délai de sécurité fini', () => {
    expect(AUTH_BOOT_TIMEOUT_MS).toBeGreaterThan(2000);
    expect(AUTH_BOOT_TIMEOUT_MS).toBeLessThanOrEqual(15000);
  });
  it('l’écran de connexion attend la fin de la vérification', () => {
    const src = fs.readFileSync('app/login.tsx', 'utf8');
    expect(src).toContain("authBootView({ initialized: authInitialized, loading: authLoading, hasUser: !!user }) !== 'login'");
  });
  it('l’écoute auth est branchée avant la lecture de session, avec délai de sécurité', () => {
    const src = fs.readFileSync('template/auth/supabase/context.tsx', 'utf8');
    expect(src.indexOf('authService.onAuthStateChange')).toBeLessThan(src.indexOf('const initializeAuth'));
    expect(src).toContain('AUTH_BOOT_TIMEOUT_MS');
  });
});
