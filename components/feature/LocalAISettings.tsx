import React, { useState } from 'react';
import { View, Text, Switch, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { useThemeColors } from '@/hooks/useThemeColors';
import { memoryModelWarning } from '@/services/localQueue';
import { DEFAULT_LOCAL_AI, XAI_URL, listLocalModels, localEndpoint, type LocalAIConfig } from '@/services/localAI';
import { Radius, Spacing } from '@/constants/theme';
import { DEFAULT_TIMEOUT_SEC, TIMEOUT_LIMITS_SEC } from '@/services/localTimeouts';

/** Champ numérique facultatif : vide = valeur par défaut ; la config garde des secondes. */
function DelayField({ label, hint, seconds, perUnit, unit, def, min, max, onChange, style, color, muted }: {
  label: string; hint: string; seconds?: number; perUnit: number; unit: string; def: number; min: number; max: number;
  onChange: (sec: number | undefined) => void; style: any; color: string; muted: string;
}) {
  const shown = seconds ? String(Math.round((seconds / perUnit) * 10) / 10) : '';
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color, fontSize: 14, fontWeight: '700' }}>{label}</Text>
      <TextInput
        value={shown}
        onChangeText={(v) => {
          const n = Number(v.replace(',', '.'));
          onChange(v.trim() === '' || !Number.isFinite(n) || n <= 0 ? undefined : Math.round(n * perUnit));
        }}
        keyboardType="numeric"
        style={style}
        placeholder={'Par défaut : ' + Math.round(def / perUnit) + ' ' + unit}
        placeholderTextColor={muted}
        accessibilityLabel={label}
      />
      <Text style={{ color: muted, fontSize: 12 }}>{hint} (entre {Math.round(min / perUnit)} et {Math.round(max / perUnit)} {unit}.)</Text>
    </View>
  );
}

export function LocalAISettings({ value, onChange }: {
  value?: LocalAIConfig; onChange: (config: LocalAIConfig) => void;
}) {
  const C = useThemeColors();
  const config = { ...DEFAULT_LOCAL_AI, ...value };
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [keyVisible, setKeyVisible] = useState(false);
  const isXai = config.protocol === 'openai' && /api\.x\.ai/i.test(config.url);
  const patch = (p: Partial<LocalAIConfig>) => onChange({ ...config, ...p });
  const endpoint = (() => { try { return localEndpoint(config); } catch { return ''; } })();
  const text = { color: C.textPrimary, fontSize: 14 };
  const input = { ...text, padding: 10, borderWidth: 1, borderColor: C.border, borderRadius: Radius.sm, backgroundColor: C.bgCardAlt };
  const test = async () => {
    setBusy(true); setStatus('');
    try {
      const found = await listLocalModels(config);
      setModels(found);
      setStatus(`Connexion réussie : ${found.length} modèle(s).`);
      // Do not silently change either selected model.
    } catch (e: any) {
      setModels([]);
      setStatus(`Échec : ${e?.message ?? e}. Vérifie l’URL, le serveur, le pare-feu et CORS.`);
    } finally { setBusy(false); }
  };
  return (
    <View style={{ padding: Spacing.md, gap: 12, backgroundColor: C.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ ...text, fontWeight: '800' }}>Fournisseur : IA locale / xAI</Text>
        <Switch accessibilityLabel="Activer IA locale" value={config.enabled} onValueChange={enabled => patch({ enabled })} />
      </View>
      <Text style={{ color: C.textMuted, fontSize: 12 }}>Activé : récit et mémoire vont directement au serveur choisi, sans proxy Supabase. Désactivé : le modèle cloud ci-dessous est utilisé.</Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {(['ollama', 'openai'] as const).map(protocol => (
          <Pressable key={protocol} onPress={() => { patch({ protocol }); setModels([]); setStatus(''); }} accessibilityRole="radio" accessibilityState={{ selected: config.protocol === protocol }}>
            <Text style={{ ...text, color: config.protocol === protocol ? C.accent : C.textMuted }}>{protocol === 'ollama' ? '● Ollama' : '● OpenAI / LM Studio'}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => { patch({ protocol: 'openai', url: XAI_URL }); setModels([]); setStatus(''); }} accessibilityRole="radio" accessibilityState={{ selected: isXai }}>
          <Text style={{ ...text, color: isXai ? C.accent : C.textMuted }}>● xAI (Grok)</Text>
        </Pressable>
      </View>
      <Text style={text}>URL du serveur</Text>
      <TextInput value={config.url} onChangeText={url => { patch({ url }); setModels([]); setStatus(''); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={input} placeholder="http://localhost:11434" placeholderTextColor={C.textMuted} />
      {endpoint ? (
        <Text selectable style={{ color: C.textMuted, fontSize: 12 }}>Adresse appelée : POST {endpoint}</Text>
      ) : null}
      {config.protocol === 'ollama' ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: C.textMuted, fontSize: 12 }}>Ollama : le modèle reste chargé 30 min après chaque appel (keep_alive), pour éviter un rechargement entre deux tours.</Text>
          <Text style={{ ...text, fontWeight: '700' }}>Taille du contexte (num_ctx) — facultatif</Text>
          <TextInput
            value={config.numCtx ? String(config.numCtx) : ''}
            onChangeText={v => { const n = Number(v.replace(/\D/g, '')); patch({ numCtx: v.trim() === '' || !Number.isFinite(n) || n <= 0 ? undefined : n }); }}
            keyboardType="numeric" style={input} placeholder="Vide = valeur du serveur" placeholderTextColor={C.textMuted} accessibilityLabel="Taille du contexte num_ctx"
          />
          <Text style={{ color: C.textMuted, fontSize: 12 }}>Laisse vide pour garder la valeur du serveur. Un num_ctx différent de celui d’un autre client (Open WebUI…) force Ollama à recharger le modèle ; trop grand, il peut saturer la mémoire du GPU. Une fois renseigné, la même valeur est envoyée à chaque appel (récit et mémoire).</Text>
        </View>
      ) : (
        <Text style={{ color: C.textMuted, fontSize: 12 }}>Protocole OpenAI (LM Studio, Open WebUI, xAI) : l’appli n’envoie ni keep_alive ni num_ctx — ces champs ne sont pas standard et certains serveurs les refusent. Pour Open WebUI (URL http://IP:3000/api), règle-les dans les paramètres avancés du modèle côté Open WebUI : ce sont eux qui s’appliquent, donc identiques à ceux de ton usage dans Open WebUI.</Text>
      )}
      {config.protocol === 'openai' ? (
        <View style={{ gap: 6 }}>
          <Text style={text}>{isXai ? 'Clé API xAI' : 'Clé API (optionnelle)'}</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput value={config.apiKey ?? ''} onChangeText={apiKey => patch({ apiKey })} secureTextEntry={!keyVisible} autoCapitalize="none" autoCorrect={false} style={{ ...input, flex: 1 }} placeholder={isXai ? 'xai-…' : 'Laisser vide pour LM Studio'} placeholderTextColor={C.textMuted} />
            <Pressable onPress={() => setKeyVisible(v => !v)} accessibilityLabel={keyVisible ? 'Masquer la clé' : 'Afficher la clé'}>
              <Text style={{ ...text, color: C.accent }}>{keyVisible ? 'Masquer' : 'Afficher'}</Text>
            </Pressable>
          </View>
          <Text style={{ color: C.textMuted, fontSize: 12 }}>Gardée dans le coffre sécurisé de l’appareil, jamais synchronisée. Avec xAI, tes messages partent chez xAI (payant à l’usage).</Text>
        </View>
      ) : null}
      <Pressable disabled={busy} onPress={() => void test()} style={{ backgroundColor: C.accentGlow, borderRadius: Radius.sm, padding: 10, flexDirection: 'row', gap: 8 }}>
        {busy ? <ActivityIndicator size="small" color={C.accent} /> : null}
        <Text style={{ ...text, color: C.accent }}>Tester la connexion / charger les modèles</Text>
      </Pressable>
      {status ? <Text accessibilityLiveRegion="polite" style={text}>{status}</Text> : null}
      {(['narrativeModel', 'memoryModel'] as const).map(key => (
        <View key={key} style={{ gap: 6 }}>
          <Text style={{ ...text, fontWeight: '700' }}>{key === 'memoryModel' ? 'Modèle pour la passe mémoire (JSON)' : 'Modèle pour le récit'}</Text>
          <TextInput style={input} value={config[key]} onChangeText={v => patch({ [key]: v })} placeholder="Choisir ci-dessous ou saisir l’identifiant exact" placeholderTextColor={C.textMuted} autoCapitalize="none" autoCorrect={false} />
          {models.map(model => (
            <Pressable key={model} onPress={() => patch({ [key]: model })} style={{ padding: 6 }}>
              <Text style={{ ...text, color: config[key] === model ? C.accent : C.textPrimary }}>{config[key] === model ? '✓ ' : ''}{model}</Text>
            </Pressable>
          ))}
        </View>
      ))}
      {memoryModelWarning(config) ? (
        <Text accessibilityRole="alert" style={{ color: C.warning ?? '#d97706', fontSize: 12 }}>⚠ {memoryModelWarning(config)}</Text>
      ) : null}
      <Text style={{ ...text, fontWeight: '800' }}>Délais (modèles lents)</Text>
      <Text style={{ color: C.textMuted, fontSize: 12 }}>Avec le streaming, une réponse qui avance n’est jamais coupée : seul le premier mot a un long délai, puis le silence maximal repart à chaque morceau reçu. Sans streaming (Android si indisponible, ou réglage « streaming » désactivé), rien n’arrive avant la fin : seule la durée totale s’applique.</Text>
      <DelayField label="Attente du premier mot (minutes)" hint="Traitement d’un long prompt, rechargement du modèle" seconds={config.firstTokenTimeoutSec} perUnit={60} unit="min" def={DEFAULT_TIMEOUT_SEC.firstToken} min={TIMEOUT_LIMITS_SEC.firstToken[0]} max={TIMEOUT_LIMITS_SEC.firstToken[1]} onChange={firstTokenTimeoutSec => patch({ firstTokenTimeoutSec })} style={input} color={C.textPrimary} muted={C.textMuted} />
      <DelayField label="Silence maximal pendant la réponse (secondes)" hint="Temps sans rien recevoir une fois la réponse commencée" seconds={config.idleTimeoutSec} perUnit={1} unit="s" def={DEFAULT_TIMEOUT_SEC.idle} min={TIMEOUT_LIMITS_SEC.idle[0]} max={TIMEOUT_LIMITS_SEC.idle[1]} onChange={idleTimeoutSec => patch({ idleTimeoutSec })} style={input} color={C.textPrimary} muted={C.textMuted} />
      <DelayField label="Durée totale maximale (minutes)" hint="Plafond de sécurité d’une requête" seconds={config.totalTimeoutSec} perUnit={60} unit="min" def={DEFAULT_TIMEOUT_SEC.total} min={TIMEOUT_LIMITS_SEC.total[0]} max={TIMEOUT_LIMITS_SEC.total[1]} onChange={totalTimeoutSec => patch({ totalTimeoutSec })} style={input} color={C.textPrimary} muted={C.textMuted} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ ...text, flex: 1 }}>Repli Gemini en cas d’échec (optionnel)</Text>
        <Switch accessibilityLabel="Autoriser le repli Gemini" value={config.fallbackGemini} onValueChange={fallbackGemini => patch({ fallbackGemini })} />
      </View>
      <Text style={{ color: C.textMuted, fontSize: 12 }}>Désactivé par défaut. Si activé, le récit / la mémoire peuvent être envoyés à Google via Supabase en cas d’erreur locale. Se déclenche sur toute erreur locale : serveur injoignable (« Failed to fetch »), contenu mixte (site HTTPS → serveur HTTP), CORS, délai dépassé, erreur HTTP, réponse vide. Nécessite ta clé Gemini (Paramètres ▸ Config IA ; sur le site web, elle est effacée à la fermeture de l’onglet) ; modèle de repli : Gemini 2.5 Flash Lite.</Text>
      <Text style={{ ...text, fontWeight: '700' }}>Première étape : installer Ollama sur le PC</Text>
      <Text selectable style={{ color: C.textMuted, fontSize: 12 }}>{'Télécharge un modèle chat : ollama pull qwen3:8b (adapter à la RAM du PC).\nPuis lance le serveur avec OLLAMA_HOST=0.0.0.0 et OLLAMA_ORIGINS=* (redémarre Ollama après changement).\nAndroid : utilise http://IP_DU_PC:11434, pas localhost (qui désigne le téléphone). Même Wi-Fi, ou adresse Tailscale ; autorise le port dans le pare-feu.\nLM Studio : démarre le serveur local (souvent http://localhost:1234), active CORS / accès réseau, choisis « OpenAI / LM Studio ». /v1 est optionnel dans l’URL.\nWeb HTTPS : le navigateur peut bloquer HTTP local (contenu mixte / accès réseau privé). Préférer Electron, ou un serveur HTTPS local correctement sécurisé.\nAttention : OLLAMA_HOST expose le serveur et ORIGINS=* autorise toute origine. Réserve-le à un réseau de confiance, limite le pare-feu ; ne publie jamais ce port sur Internet.'}</Text>
    </View>
  );
}
