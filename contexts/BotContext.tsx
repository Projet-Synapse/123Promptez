import type { LocalAIConfig } from '@/services/localAI';
import React, { createContext, useState, ReactNode, useCallback, useEffect, useRef } from 'react';
import { getSecret, setSecret, extractSecrets, stripSecrets, applySecrets, SECRET_NAMES, secretWriteAction } from '@/services/secretStore';

export interface KBSource {
  id: string;
  type: 'text' | 'file' | 'url' | 'faq' | 'schema';
  label: string;
  content: string;
  addedAt: Date;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

export interface AgentTool {
  id: string;
  enabled: boolean;
  config?: Record<string, string>;
}

export interface ConnectedApp {
  id: string;
  name: string;
  webhookUrl: string;
  description: string;
  enabled: boolean;
  /** MaterialIcons name for catalogue presets */
  icon?: string;
  color?: string;
  /** Stable catalogue id (github, supabase, …) — kept alongside legacy webhook apps */
  presetId?: string;
  comingSoon?: boolean;
}

// Custom AI agent definition
export interface CustomAgent {
  id: string;
  name: string;
  role: string;
  description: string;
  model: string; // provider/model id
  icon: string;
  color: string;
  enabled: boolean;
  complexity: 1 | 2 | 3; // 1=simple, 2=moderate, 3=complex tasks
  promptPrefix: string; // injected before user message when agent is active
}

export interface LLMConfig {
  localAI?: LocalAIConfig;
  model: string;
  temperature: number;
  maxTokens: number;
  topP: number;
  systemPrompt: string;
  streaming: boolean;
}

export interface ChatAttachmentRef {
  id: string;
  kind: 'image' | 'file';
  name: string;
  mimeType: string;
  size: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  /** Références légères vers les pièces jointes stockées localement (jamais de base64). */
  attachments?: ChatAttachmentRef[];
  toolsUsed?: string[];
  /** Raisonnement étendu de l'IA (mode Réfléchie) — affiché repliable */
  thinking?: string;
  /** Questionnaire interactif attaché à cette réponse (marqueur [QUESTIONNAIRE:…]) */
  /** Simulation : dilemme décisif ([CHOIX: …]) */
  dilemma?: { question: string; options: string[] };
  questionnaire?: { titre?: string; questions: { question: string; options?: string[]; libre?: boolean }[] };
}

export interface BotConfig {
  id: string;
  name: string;
  description: string;
  avatarColor: string;
  llmConfig: LLMConfig;
  kbSources: KBSource[];
  faqItems: FAQItem[];
  agentTools: AgentTool[];
  connectedApps: ConnectedApp[];
  customAgents: CustomAgent[];
  apiKey: string;
}

interface BotContextType {
  bot: BotConfig;
  updateBot: (updates: Partial<BotConfig>) => void;
  updateLLMConfig: (updates: Partial<LLMConfig>) => void;
  resetBot: () => void;
  addKBSource: (source: Omit<KBSource, 'id' | 'addedAt'>) => void;
  removeKBSource: (id: string) => void;
  addFAQItem: (item: Omit<FAQItem, 'id'>) => void;
  removeFAQItem: (id: string) => void;
  toggleAgentTool: (toolId: string) => void;
  updateAgentToolConfig: (toolId: string, config: Record<string, string>) => void;
  addConnectedApp: (app: Omit<ConnectedApp, 'id'>) => void;
  removeConnectedApp: (id: string) => void;
  toggleConnectedApp: (id: string) => void;
  updateConnectedApp: (id: string, updates: Partial<ConnectedApp>) => void;
  /** Enable/disable a catalogue connector; creates connectedApps entry if missing (field name kept for cloud compat). */
  setPresetConnectorEnabled: (preset: Omit<ConnectedApp, 'id' | 'enabled'> & { id: string }, enabled: boolean) => void;
  // Custom agents
  addCustomAgent: (agent: Omit<CustomAgent, 'id'>) => void;
  updateCustomAgent: (id: string, updates: Partial<CustomAgent>) => void;
  removeCustomAgent: (id: string) => void;
  toggleCustomAgent: (id: string) => void;
  // Cloud hydration
  hydrateFromCloud: (data: Partial<BotConfig>) => void;
  /** true quand les secrets du coffre local ont été relus (démarrage terminé). */
  secretsLoaded: boolean;
  // Legacy
  chatMessages: ChatMessage[];
  addChatMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
  clearChat: () => void;
}

const DEFAULT_BOT: BotConfig = {
  id: 'bot-1',
  name: 'Mon Assistant IA',
  description: 'Un assistant IA personnalisé et agentique',
  avatarColor: '#3D7EFF',
  apiKey: '',
  llmConfig: {
    model: 'claude-sonnet-5',
    temperature: 0.7,
    // 8192 minimum : le thinking adaptatif (Sonnet/Opus) partage ce budget
    // avec la réponse — un plafond court renvoie des réponses vides.
    maxTokens: 8192,
    topP: 0.9,
    systemPrompt: 'Tu es un assistant IA utile, précis et concis. Tu répondras toujours en français sauf si on te parle dans une autre langue.',
    streaming: true,
  },
  kbSources: [
    { id: 'kb-demo', type: 'text', label: 'Instructions générales', content: 'Cet assistant a été créé pour démontrer les capacités de la plateforme.', addedAt: new Date() },
  ],
  faqItems: [
    { id: 'faq-1', question: 'Comment fonctionne cet assistant ?', answer: 'Il utilise un LLM enrichi avec votre base de connaissances personnalisée.' },
  ],
  agentTools: [
    { id: 'web_search', enabled: false },
    { id: 'image_analysis', enabled: false },
    { id: 'db_access', enabled: false },
    { id: 'automation', enabled: false },
    { id: 'code_exec', enabled: false },
    { id: 'file_read', enabled: true },
  ],
  connectedApps: [],
  customAgents: [],
};

export const BotContext = createContext<BotContextType | undefined>(undefined);

export function BotProvider({ children, onDataChange }: { children: ReactNode; onDataChange?: (bot: BotConfig) => void }) {
  const [bot, setBot] = useState<BotConfig>(DEFAULT_BOT);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [secretsLoaded, setSecretsLoaded] = useState(false);

  // Secrets connus (coffre local) — sert à détecter les changements à persister.
  const secretsRef = useRef<{ apiKey?: string; githubToken?: string; xaiKey?: string }>({});

  // Au démarrage : recharge les secrets depuis le coffre local.
  useEffect(() => {
    (async () => {
      const [apiKey, githubToken, xaiKey] = await Promise.all([getSecret('apiKey'), getSecret('githubToken'), getSecret('xaiKey')]);
      // Ne pas écraser une clé migrée depuis le cloud entre-temps.
      if (apiKey) secretsRef.current.apiKey = apiKey;
      if (githubToken) secretsRef.current.githubToken = githubToken;
      if (xaiKey) secretsRef.current.xaiKey = xaiKey;
      if (apiKey || githubToken || xaiKey) setBot(prev => applySecrets(prev, { ...secretsRef.current }));
      setSecretsLoaded(true);
    })();
  }, []);

  const persistSecrets = useCallback((cfg: BotConfig, prev?: BotConfig) => {
    const s = extractSecrets(cfg);
    const before = prev ? extractSecrets(prev) : {};
    for (const name of SECRET_NAMES) {
      const next = s[name] ?? '';
      const known = secretsRef.current[name] ?? '';
      const action = secretWriteAction(next, known, before[name] ?? '');
      if (action === 'keep') continue;
      if (action === 'remove') {
        secretsRef.current[name] = '';
        void setSecret(name, '');
        continue;
      }
      secretsRef.current[name] = next;
      void setSecret(name, next);
    }
  }, []);

  // Toute modification : secrets → coffre local, reste → cloud (sans secrets).
  // prev : état avant la modification. Un secret vide n'est effacé du coffre que
  // si l'état précédent le contenait (= l'utilisatrice l'a vidé). Sinon la clé
  // n'est simplement pas encore chargée en mémoire (démarrage, profil cloud
  // reçu sans secret, IA locale pas encore hydratée) : on garde le coffre intact.
  const notify = useCallback((newBot: BotConfig, prev?: BotConfig) => {
    persistSecrets(newBot, prev);
    if (onDataChange) onDataChange(stripSecrets(newBot));
  }, [onDataChange, persistSecrets]);

  const updateBot = (updates: Partial<BotConfig>) => {
    setBot(prev => {
      const next = { ...prev, ...updates };
      notify(next, prev);
      return next;
    });
  };

  const updateLLMConfig = (updates: Partial<LLMConfig>) => {
    setBot(prev => {
      const next = { ...prev, llmConfig: { ...prev.llmConfig, ...updates } };
      notify(next, prev);
      return next;
    });
  };

  // Restores the bot to its factory defaults, keeping its id stable so
  // any cloud record tied to this bot is updated rather than orphaned.
  const resetBot = () => {
    setBot(prev => {
      const next = { ...DEFAULT_BOT, id: prev.id };
      notify(next, prev);
      return next;
    });
  };

  const addKBSource = (source: Omit<KBSource, 'id' | 'addedAt'>) => {
    const newSource: KBSource = { ...source, id: `kb-${Date.now()}`, addedAt: new Date() };
    setBot(prev => {
      const next = { ...prev, kbSources: [...prev.kbSources, newSource] };
      notify(next, prev);
      return next;
    });
  };

  const removeKBSource = (id: string) => {
    setBot(prev => {
      const next = { ...prev, kbSources: prev.kbSources.filter(s => s.id !== id) };
      notify(next, prev);
      return next;
    });
  };

  const addFAQItem = (item: Omit<FAQItem, 'id'>) => {
    const newItem: FAQItem = { ...item, id: `faq-${Date.now()}` };
    setBot(prev => {
      const next = { ...prev, faqItems: [...prev.faqItems, newItem] };
      notify(next, prev);
      return next;
    });
  };

  const removeFAQItem = (id: string) => {
    setBot(prev => {
      const next = { ...prev, faqItems: prev.faqItems.filter(f => f.id !== id) };
      notify(next, prev);
      return next;
    });
  };

  const toggleAgentTool = (toolId: string) => {
    setBot(prev => {
      const next = {
        ...prev,
        agentTools: prev.agentTools.map(t => t.id === toolId ? { ...t, enabled: !t.enabled } : t),
      };
      notify(next, prev);
      return next;
    });
  };

  const updateAgentToolConfig = (toolId: string, config: Record<string, string>) => {
    setBot(prev => {
      const next = {
        ...prev,
        agentTools: prev.agentTools.map(t => t.id === toolId ? { ...t, config } : t),
      };
      notify(next, prev);
      return next;
    });
  };

  const addConnectedApp = (app: Omit<ConnectedApp, 'id'>) => {
    const newApp: ConnectedApp = { ...app, id: `app-${Date.now()}` };
    setBot(prev => {
      const next = { ...prev, connectedApps: [...prev.connectedApps, newApp] };
      notify(next, prev);
      return next;
    });
  };

  const removeConnectedApp = (id: string) => {
    setBot(prev => {
      const next = { ...prev, connectedApps: prev.connectedApps.filter(a => a.id !== id) };
      notify(next, prev);
      return next;
    });
  };

  const toggleConnectedApp = (id: string) => {
    setBot(prev => {
      const next = {
        ...prev,
        connectedApps: prev.connectedApps.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a),
      };
      notify(next, prev);
      return next;
    });
  };


  const updateConnectedApp = (id: string, updates: Partial<ConnectedApp>) => {
    setBot(prev => {
      const next = {
        ...prev,
        connectedApps: prev.connectedApps.map(a => a.id === id ? { ...a, ...updates } : a),
      };
      notify(next, prev);
      return next;
    });
  };

  const setPresetConnectorEnabled = (
    preset: Omit<ConnectedApp, 'id' | 'enabled'> & { id: string },
    enabled: boolean,
  ) => {
    setBot(prev => {
      const apps = prev.connectedApps ?? [];
      const existing = apps.find(a => a.id === preset.id || a.presetId === preset.id);
      let connectedApps: ConnectedApp[];
      if (existing) {
        connectedApps = apps.map(a =>
          a.id === existing.id
            ? {
                ...a,
                enabled,
                name: preset.name,
                description: preset.description,
                icon: preset.icon ?? a.icon,
                color: preset.color ?? a.color,
                presetId: preset.presetId ?? preset.id,
                comingSoon: preset.comingSoon ?? a.comingSoon,
                webhookUrl: a.webhookUrl || preset.webhookUrl || '',
              }
            : a,
        );
      } else {
        connectedApps = [
          ...apps,
          {
            id: preset.id,
            name: preset.name,
            description: preset.description,
            webhookUrl: preset.webhookUrl || '',
            enabled,
            icon: preset.icon,
            color: preset.color,
            presetId: preset.presetId ?? preset.id,
            comingSoon: preset.comingSoon,
          },
        ];
      }
      const next = { ...prev, connectedApps };
      notify(next, prev);
      return next;
    });
  };

  // ── Custom agents ────────────────────────────────────────────────────────────
  const addCustomAgent = (agent: Omit<CustomAgent, 'id'>) => {
    const newAgent: CustomAgent = { ...agent, id: `agent-${Date.now()}` };
    setBot(prev => {
      const next = { ...prev, customAgents: [...(prev.customAgents ?? []), newAgent] };
      notify(next, prev);
      return next;
    });
  };

  const updateCustomAgent = (id: string, updates: Partial<CustomAgent>) => {
    setBot(prev => {
      const next = {
        ...prev,
        customAgents: (prev.customAgents ?? []).map(a => a.id === id ? { ...a, ...updates } : a),
      };
      notify(next, prev);
      return next;
    });
  };

  const removeCustomAgent = (id: string) => {
    setBot(prev => {
      const next = { ...prev, customAgents: (prev.customAgents ?? []).filter(a => a.id !== id) };
      notify(next, prev);
      return next;
    });
  };

  const toggleCustomAgent = (id: string) => {
    setBot(prev => {
      const next = {
        ...prev,
        customAgents: (prev.customAgents ?? []).map(a => a.id === id ? { ...a, enabled: !a.enabled } : a),
      };
      notify(next, prev);
      return next;
    });
  };

  // ── Cloud hydration ──────────────────────────────────────────────────────────
  const hydrateFromCloud = useCallback((data: Partial<BotConfig>) => {
    if (!data) return;
    // Migration : une clé encore présente dans le cloud passe dans le coffre
    // local (si aucune clé locale), puis est retirée des données entrantes.
    const cloudSecrets = extractSecrets(data);
    const hadCloudSecret = !!(cloudSecrets.apiKey || cloudSecrets.githubToken || cloudSecrets.xaiKey);
    const migrate: { apiKey?: string; githubToken?: string; xaiKey?: string } = {};
    if (cloudSecrets.xaiKey && !secretsRef.current.xaiKey) migrate.xaiKey = cloudSecrets.xaiKey;
    if (cloudSecrets.apiKey && !secretsRef.current.apiKey) migrate.apiKey = cloudSecrets.apiKey;
    if (cloudSecrets.githubToken && !secretsRef.current.githubToken) migrate.githubToken = cloudSecrets.githubToken;
    if (migrate.apiKey) { secretsRef.current.apiKey = migrate.apiKey; void setSecret('apiKey', migrate.apiKey); }
    if (migrate.githubToken) { secretsRef.current.githubToken = migrate.githubToken; void setSecret('githubToken', migrate.githubToken); }
    if (migrate.xaiKey) { secretsRef.current.xaiKey = migrate.xaiKey; void setSecret('xaiKey', migrate.xaiKey); }
    data = stripSecrets(data);
    setBot(prev => applySecrets({
      ...prev,
      ...data,
      // Ensure nested objects are merged properly, not replaced with stale defaults
      llmConfig: data.llmConfig ? { ...prev.llmConfig, ...data.llmConfig } : prev.llmConfig,
      kbSources: data.kbSources ? data.kbSources.map(s => ({ ...s, addedAt: new Date(s.addedAt) })) : prev.kbSources,
      agentTools: data.agentTools ?? prev.agentTools,
      customAgents: data.customAgents ?? prev.customAgents ?? [],
      connectedApps: (data as any).connectedApps
        ?? (data as any).connectors
        ?? prev.connectedApps,
      faqItems: data.faqItems ?? prev.faqItems,
    }, secretsRef.current));
    // Ré-enregistre bot_config sans secret pour nettoyer la copie cloud.
    if (hadCloudSecret && onDataChange) {
      setBot(cur => { onDataChange(stripSecrets(cur)); return cur; });
    }
  }, [onDataChange]);

  const addChatMessage = (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    const newMsg: ChatMessage = { ...msg, id: `msg-${Date.now()}`, timestamp: new Date() };
    setChatMessages(prev => [...prev, newMsg]);
  };

  const clearChat = () => setChatMessages([]);

  return (
    <BotContext.Provider value={{
      bot, secretsLoaded, updateBot, updateLLMConfig, resetBot,
      addKBSource, removeKBSource,
      addFAQItem, removeFAQItem,
      toggleAgentTool, updateAgentToolConfig,
      addConnectedApp, removeConnectedApp, toggleConnectedApp, updateConnectedApp, setPresetConnectorEnabled,
      addCustomAgent, updateCustomAgent, removeCustomAgent, toggleCustomAgent,
      hydrateFromCloud,
      chatMessages, addChatMessage, clearChat,
    }}>
      {children}
    </BotContext.Provider>
  );
}
