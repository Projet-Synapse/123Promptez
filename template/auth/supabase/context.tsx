import React, { createContext, useContext, useState, useEffect, ReactNode, useMemo } from 'react';
import { AuthUser } from '../types';
import { authService } from './service';
import { AUTH_BOOT_TIMEOUT_MS } from '@/services/authBoot';

interface AuthContextState {
  user: AuthUser | null;
  loading: boolean;
  operationLoading: boolean;
  initialized: boolean;
}

interface AuthContextActions {
  setOperationLoading: (loading: boolean) => void;
}

type AuthContextType = AuthContextState & AuthContextActions;

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [state, setState] = useState<AuthContextState>({
    user: null,
    loading: true,
    operationLoading: false,
    initialized: false,
  });

  const updateState = (updates: Partial<AuthContextState>) => {
    setState(prevState => {
      const newState = { ...prevState, ...updates };
      return newState;
    });
  };

  const setOperationLoading = (loading: boolean) => {
    updateState({ operationLoading: loading });
  };

  useEffect(() => {
    let isMounted = true;
    let authSubscription: any = null;
    let settled = false;

    // Débloque l'interface une seule fois, avec l'utilisateur connu (ou null).
    const settle = (user: AuthUser | null | undefined) => {
      if (!isMounted || settled) return;
      settled = true;
      clearTimeout(safety);
      updateState(user === undefined ? { loading: false, initialized: true } : { user, loading: false, initialized: true });
    };

    // Sécurité : jamais bloqué indéfiniment (stockage lent, hors ligne…).
    const safety = setTimeout(() => settle(undefined), AUTH_BOOT_TIMEOUT_MS);

    // Écoute branchée AVANT la lecture : l'évènement INITIAL_SESSION de Supabase
    // (émis une fois la session restaurée) n'est plus manqué.
    try {
      authSubscription = authService.onAuthStateChange((authUser) => {
        if (!isMounted) return;
        if (!settled) { settle(authUser); return; }
        updateState({ user: authUser });
      });
    } catch {
      /* client indisponible */
    }

    const initializeAuth = async () => {
      try {
        const urlHasOAuthCode =
          typeof window !== 'undefined' &&
          (window.location.search.includes('code=') ||
            window.location.hash.includes('code=') ||
            window.location.search.includes('error=') ||
            window.location.hash.includes('error='));

        let currentUser: Awaited<ReturnType<typeof authService.getCurrentUser>> = null;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            currentUser = await authService.getCurrentUser();
            lastError = null;
            break;
          } catch (err) {
            lastError = err;
            await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
          }
        }
        if (lastError) {
          console.warn('[Template:AuthProvider] getCurrentUser retries exhausted:', lastError);
        }

        if (!currentUser && urlHasOAuthCode) {
          for (let i = 0; i < 3 && !currentUser; i++) {
            await new Promise((r) => setTimeout(r, 300));
            try {
              currentUser = await authService.getCurrentUser();
            } catch {
              /* échange PKCE encore en cours */
            }
          }
        }

        // Lecture en échec : ne pas conclure « déconnecté », INITIAL_SESSION ou le délai trancheront.
        if (lastError && !currentUser) return;
        settle(currentUser);
      } catch (error) {
        console.warn('[Template:AuthProvider] Auth initialization failed:', error);
      }
    };

    initializeAuth();

    return () => {
      isMounted = false;
      clearTimeout(safety);
      if (authSubscription?.unsubscribe) {
        authSubscription.unsubscribe();
      }
    };
  }, []);

  const contextValue: AuthContextType = {
    ...state,
    setOperationLoading,
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

// useAuthContext Hook - internal use
export function useAuthContext(): AuthContextType {
  const context = useContext(AuthContext);
  
  if (context === undefined) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  
  return context;
}