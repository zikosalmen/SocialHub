import { useState, useEffect } from 'react';
import { keysApi } from '../api/keysApi';
import {
  KeyRound, Sparkles, Eye, EyeOff, CheckCircle2,
  AlertCircle, ExternalLink, HelpCircle, Save, Play, ShieldCheck,
  ChevronDown, ChevronUp, Copy, Check, Info, Cpu, Layers,
  ChevronLeft, ChevronRight, Pause, MousePointer, ShieldAlert,
  ArrowRight, Globe, Lock, Terminal, Wrench, ZoomIn
} from 'lucide-react';

// Import des images réelles de capture d'écran
import metaStep1Img from '../assets/meta-step1-home.png';
import metaStep2Img from '../assets/meta-step2-create-app.jpg';
import metaStep3Img from '../assets/meta-step3-tools-menu.jpg';
import metaStep4Img from '../assets/meta-step4-graph-explorer.jpg';
import metaStep5Img from '../assets/meta-step5-generate-token.jpg';
import metaStep6Img from '../assets/meta-step6-page-id.jpg';

import geminiStep1Img from '../assets/gemini-step1-home.png';
import geminiStep2Img from '../assets/gemini-step2-get-api-key.jpg';
import geminiStep3Img from '../assets/gemini-step3-create-key.jpg';

import ModernSelect from '../components/ModernSelect';

const FacebookIcon = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

// -------------------------------------------------------------
// COMPOSANT CURSEUR SOURIS ANIMÉ (ANIMATED MOUSE CURSOR)
// -------------------------------------------------------------
function AnimatedCursor({ x = '50%', y = '50%', label = 'Cliquer ici', color = '#38bdf8' }) {
  const xNum = parseFloat(x) || 50;
  const yNum = parseFloat(y) || 50;

  // Détection intelligente : si le curseur est dans la moitié droite (>= 45%), l'étiquette s'affiche à GAUCHE
  // pour ne JAMAIS déborder ni être coupée par le bord droit du conteneur.
  const isRight = xNum >= 45;
  const isBottom = yNum > 65;

  return (
    <div style={{
      position: 'absolute',
      left: x,
      top: y,
      pointerEvents: 'none',
      zIndex: 60,
      animation: 'cursorClickAnim 2.4s infinite ease-in-out',
      transition: 'left 0.4s cubic-bezier(0.4, 0, 0.2, 1), top 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
    }}>
      {/* Pointeur curseur SVG avec onde de clic à la pointe */}
      <div style={{ position: 'relative', width: '28px', height: '28px' }}>
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            filter: 'drop-shadow(0 3px 8px rgba(0,0,0,0.9))'
          }}
        >
          <path
            d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87a.5.5 0 0 0 .35-.85L6.35 2.85a.5.5 0 0 0-.85.36z"
            fill={color}
            stroke="#ffffff"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
        {/* Onde de clic animée (Ripple effect) à la pointe de la flèche */}
        <span
          className="cursor-ripple"
          style={{
            position: 'absolute',
            top: '3px',
            left: '5px',
            borderColor: color
          }}
        />
      </div>

      {label && (
        <div style={{
          position: 'absolute',
          // Si le curseur est à droite, l'étiquette se place à gauche avec marge
          ...(isRight
            ? { right: '100%', marginRight: '8px' }
            : { left: '100%', marginLeft: '8px' }),
          // Si le curseur est en bas, l'étiquette s'aligne en bas
          ...(isBottom
            ? { bottom: '0px' }
            : { top: '0px' }),
          background: 'rgba(15, 23, 42, 0.96)',
          border: `1.5px solid ${color}`,
          borderRadius: '8px',
          padding: '6px 12px',
          color: '#ffffff',
          fontSize: '11px',
          fontWeight: 700,
          boxShadow: '0 8px 24px rgba(0,0,0,0.9), 0 0 12px ' + color + '40',
          whiteSpace: 'nowrap',
          maxWidth: '260px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          letterSpacing: '0.2px',
          backdropFilter: 'blur(8px)',
        }}>
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// COMPOSANT CADRE DE CAPTURE RÉELLE (REAL SCREENSHOT VIEWER) — Design moderne pleine largeur
// -------------------------------------------------------------
function RealScreenshotViewer({ imageSrc, alt, url, cursorX, cursorY, cursorLabel, cursorColor = '#38bdf8' }) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  return (
    <div style={{
      borderRadius: '16px',
      overflow: 'hidden',
      background: '#0a0f1e',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      boxShadow: '0 20px 60px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(56,189,248,0.08)',
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
    }}>
      {/* Barre navigateur macOS-style */}
      <div style={{
        background: 'linear-gradient(180deg, #1a2035 0%, #141929 100%)',
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
        flexShrink: 0,
      }}>
        {/* Boutons trafic */}
        <div style={{ display: 'flex', gap: '7px', flexShrink: 0 }}>
          <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#ff5f57', display: 'inline-block', boxShadow: '0 0 6px rgba(255,95,87,0.5)' }} />
          <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#febc2e', display: 'inline-block', boxShadow: '0 0 6px rgba(254,188,46,0.4)' }} />
          <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#28c840', display: 'inline-block', boxShadow: '0 0 6px rgba(40,200,64,0.4)' }} />
        </div>

        {/* Barre URL */}
        <div style={{
          flex: 1,
          background: 'rgba(255, 255, 255, 0.06)',
          borderRadius: '8px',
          padding: '5px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          minWidth: 0,
        }}>
          <Lock size={11} color="#28c840" strokeWidth={2.5} />
          <span style={{ color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace', fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {url}
          </span>
        </div>

        {/* Badge */}
        <div style={{
          fontSize: '10px', fontWeight: 700, color: '#38bdf8', letterSpacing: '0.3px',
          background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.25)',
          padding: '3px 10px', borderRadius: '20px', flexShrink: 0,
        }}>
          Capture Réelle
        </div>
      </div>

      {/* Zone image — hauteur adaptative avec aspect ratio */}
      <div style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16/9',
        background: '#070a12',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '240px',
      }}>
        {/* Skeleton loader */}
        {!imgLoaded && !imgError && (
          <div style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(90deg, #0d1526 0%, #172040 50%, #0d1526 100%)',
            backgroundSize: '200% 100%',
            animation: 'shimmer 1.6s infinite',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <div style={{ color: '#334155', fontSize: '13px', fontWeight: 500 }}>Chargement de la capture…</div>
          </div>
        )}

        {imgError && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: '10px',
            background: 'rgba(7,10,18,0.9)',
          }}>
            <div style={{ fontSize: '32px' }}>📸</div>
            <div style={{ color: '#475569', fontSize: '12px' }}>Aperçu non disponible</div>
          </div>
        )}

        <img
          src={imageSrc}
          alt={alt}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgError(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'top center',
            display: imgLoaded ? 'block' : 'none',
          }}
        />

        {/* Gradient bas pour fondu vers le panneau d'infos */}
        {imgLoaded && (
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0, height: '40px',
            background: 'linear-gradient(to top, rgba(7, 10, 18, 0.8), transparent)',
            pointerEvents: 'none',
            zIndex: 10,
          }} />
        )}

        {/* Curseur animé — zIndex 60, toujours au premier plan */}
        {imgLoaded && <AnimatedCursor x={cursorX} y={cursorY} label={cursorLabel} color={cursorColor} />}
      </div>
    </div>
  );
}

export default function ApiKeysPage() {
  const [config, setConfig] = useState({
    aiProvider: 'gemini',
    aiModel: 'gemini-1.5-flash',
    aiKeyConfigured: false,
    aiKeyMasked: '',
    metaTokenConfigured: false,
    metaTokenMasked: '',
    metaPageId: '',
    metaPageName: ''
  });

  // Form inputs
  const [aiProvider, setAiProvider] = useState('gemini');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiModel, setAiModel] = useState('gemini-1.5-flash');
  const [showAiKey, setShowAiKey] = useState(false);

  // Dynamic model list
  const [availableModels, setAvailableModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsSource, setModelsSource] = useState('default'); // 'live' | 'default'

  const [metaAccessToken, setMetaAccessToken] = useState('');
  const [metaPageId, setMetaPageId] = useState('');
  const [metaPageName, setMetaPageName] = useState('');
  const [showMetaToken, setShowMetaToken] = useState(false);

  // Auto-save state
  const [autoSaving, setAutoSaving] = useState(false);    // spinner discret
  const [autoSaved, setAutoSaved] = useState(false);       // coche verte rapide

  // Status & tests
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);

  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);

  const [testingMeta, setTestingMeta] = useState(false);
  const [metaTestResult, setMetaTestResult] = useState(null);

  // Guide state
  const [activeTab, setActiveTab] = useState('meta-guide'); // 'meta-guide' or 'gemini-guide'
  const [metaStep, setMetaStep] = useState(1);
  const [geminiStep, setGeminiStep] = useState(1);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [copiedKey, setCopiedKey] = useState(null);

  useEffect(() => {
    loadConfig();
  }, []);

  // Charge les modèles disponibles depuis l'API à chaque changement de fournisseur ou de clé saisie
  useEffect(() => {
    if (aiProvider === 'demo') {
      setAvailableModels([{ value: 'demo-model', label: 'Simulateur Démo Local' }]);
      setModelsSource('local');
      return;
    }
    let cancelled = false;
    const fetchModels = async () => {
      setModelsLoading(true);
      try {
        // Passe la clé saisie si elle est nouvelle (pas masquée), sinon utilise la clé stockée
        const keyToSend = aiApiKey && !aiApiKey.startsWith('***') && !aiApiKey.includes('...') ? aiApiKey : undefined;
        const data = await keysApi.fetchModels(aiProvider, keyToSend);
        if (cancelled) return;
        const opts = (data.models || []).map(m => ({
          value: m.id,
          label: m.label || m.id,
          description: m.description || ''
        }));
        setAvailableModels(opts.length > 0 ? opts : fallbackModels(aiProvider));
        setModelsSource(data.source || 'default');
        // Si le modèle actuel n'est pas dans la nouvelle liste → sélectionner le meilleur
        if (opts.length > 0) {
          const hasCurrent = opts.some(o => o.value === aiModel);
          if (!hasCurrent) {
            const best = opts.find(o => o.value.includes('1.5-flash') || o.value.includes('2.0-flash'))
              || opts.find(o => o.value.includes('flash'))
              || opts[0];
            setAiModel(best.value);
          }
        }
      } catch {
        if (!cancelled) {
          setAvailableModels(fallbackModels(aiProvider));
          setModelsSource('default');
        }
      } finally {
        if (!cancelled) setModelsLoading(false);
      }
    };
    // Debounce de 600ms pour éviter trop d'appels quand l'utilisateur tape la clé
    const timer = setTimeout(fetchModels, 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [aiProvider, aiApiKey]);  // eslint-disable-line react-hooks/exhaustive-deps

  const fallbackModels = (provider) => provider === 'gemini'
    ? [
        { value: 'gemini-2.0-flash', label: 'gemini-2.0-flash', description: 'Nouvelle génération' },
        { value: 'gemini-1.5-flash', label: 'gemini-1.5-flash', description: 'Ultra rapide & Recommandé' },
        { value: 'gemini-1.5-pro', label: 'gemini-1.5-pro', description: 'Raisonnement avancé' },
      ]
    : [
        { value: 'gpt-4o', label: 'gpt-4o', description: 'Modèle complet' },
        { value: 'gpt-4o-mini', label: 'gpt-4o-mini', description: 'Économique & Efficace' },
      ];

  // Synchronise et garantit qu'un modèle valide est TOUJOURS sélectionné dès que les modèles sont disponibles
  useEffect(() => {
    if (availableModels.length === 0) return;
    const isCurrentInList = availableModels.some(m => m.value === aiModel);
    if (!isCurrentInList) {
      const best = availableModels.find(m => m.value.includes('1.5-flash') || m.value.includes('2.0-flash'))
        || availableModels.find(m => m.value.includes('flash'))
        || availableModels[0];
      if (best) {
        setAiModel(best.value);
      }
    }
  }, [availableModels, aiModel]);

  // ─── AUTO-SAVE CLÉ IA ────────────────────────────────────────────────────
  // Dès que l'utilisateur cesse de taper la clé IA pendant 1,5s → sauvegarde auto
  useEffect(() => {
    const key = aiApiKey.trim();
    if (!key || key.startsWith('***') || key.includes('...')) return;
    const timer = setTimeout(async () => {
      setAutoSaving(true);
      setAutoSaved(false);
      try {
        await keysApi.updateConfig({ aiProvider, aiModel, aiApiKey: key, metaPageId, metaPageName });
        setAutoSaved(true);
        setAiApiKey('');
        await loadConfig();
        setTimeout(() => setAutoSaved(false), 2500);
      } catch { /* silencieux — l'utilisateur peut quand même cliquer Enregistrer */ }
      finally { setAutoSaving(false); }
    }, 1500);
    return () => clearTimeout(timer);
  }, [aiApiKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── AUTO-SAVE JETON META ────────────────────────────────────────────────
  // Dès que l'utilisateur cesse de taper le jeton Meta pendant 1,5s → sauvegarde auto
  useEffect(() => {
    const token = metaAccessToken.trim();
    if (!token || token.startsWith('***') || token.includes('...')) return;
    const timer = setTimeout(async () => {
      setAutoSaving(true);
      setAutoSaved(false);
      try {
        await keysApi.updateConfig({ aiProvider, aiModel, metaAccessToken: token, metaPageId, metaPageName });
        setAutoSaved(true);
        setMetaAccessToken('');
        await loadConfig();
        setTimeout(() => setAutoSaved(false), 2500);
      } catch { /* silencieux */ }
      finally { setAutoSaving(false); }
    }, 1500);
    return () => clearTimeout(timer);
  }, [metaAccessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Défilement automatique du tutoriel (slideshow pédagogique)
  useEffect(() => {
    if (!isAutoPlaying) return;
    const interval = setInterval(() => {
      if (activeTab === 'meta-guide') {
        setMetaStep((prev) => (prev >= 6 ? 1 : prev + 1));
      } else {
        setGeminiStep((prev) => (prev >= 3 ? 1 : prev + 1));
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [isAutoPlaying, activeTab]);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const data = await keysApi.getConfig();
      setConfig(data);
      setAiProvider(data.aiProvider || 'gemini');
      setAiModel(data.aiModel || 'gemini-1.5-flash');
      setMetaPageId(data.metaPageId || '');
      setMetaPageName(data.metaPageName || '');
    } catch (err) {
      console.warn('Erreur chargement configuration:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSaveStatus(null);
    try {
      const payload = {
        aiProvider,
        aiModel,
        metaPageId,
        metaPageName,
      };
      if (aiApiKey.trim()) {
        payload.aiApiKey = aiApiKey.trim();
      }
      if (metaAccessToken.trim()) {
        payload.metaAccessToken = metaAccessToken.trim();
      }

      await keysApi.updateConfig(payload);
      setSaveStatus({ type: 'success', message: 'Paramètres et clés API enregistrés avec succès !' });
      setAiApiKey('');
      setMetaAccessToken('');
      await loadConfig();
    } catch (err) {
      setSaveStatus({ type: 'error', message: err.response?.data?.message || 'Erreur lors de la sauvegarde.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const modelToSend = aiModel || (availableModels[0]?.value) || (aiProvider === 'gemini' ? 'gemini-1.5-flash' : 'gpt-4o-mini');
      const res = await keysApi.testAi({
        provider: aiProvider,
        apiKey: aiApiKey,
        model: modelToSend
      });
      setAiTestResult(res);
    } catch (err) {
      setAiTestResult({
        success: false,
        message: err.response?.data?.message || 'Échec de communication avec le serveur.'
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleTestMeta = async () => {
    setTestingMeta(true);
    setMetaTestResult(null);
    try {
      const res = await keysApi.testMeta({
        accessToken: metaAccessToken,
        pageId: metaPageId
      });
      setMetaTestResult(res);
      // Auto-remplissage immédiat de l'ID et du Nom dès que Meta répond
      if (res.success && res.pageId) {
        setMetaPageId(res.pageId);
        if (res.pageName) {
          setMetaPageName(res.pageName);
        }
      }
    } catch (err) {
      setMetaTestResult({
        success: false,
        message: err.response?.data?.message || 'Échec de communication avec le serveur.'
      });
    } finally {
      setTestingMeta(false);
    }
  };

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const inputStyle = {
    width: '100%',
    padding: '11px 14px',
    borderRadius: '10px',
    background: 'rgba(255, 255, 255, 0.04)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    color: '#f8fafc',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'monospace'
  };

  // Liste des étapes pour Meta Graph API
  const metaStepsList = [
    { num: 1, title: 'Portail Meta Dev' },
    { num: 2, title: 'Créer App Entreprise' },
    { num: 3, title: 'Menu Outils' },
    { num: 4, title: 'Sélection Page & Permissions' },
    { num: 5, title: 'Générer Jeton (EAA...)' },
    { num: 6, title: 'Trouver Page ID' }
  ];

  // Liste des étapes pour Gemini API
  const geminiStepsList = [
    { num: 1, title: 'Google AI Studio' },
    { num: 2, title: 'Menu Get API key' },
    { num: 3, title: 'Créer & Copier Clé' }
  ];

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      
      {/* Header */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{
                padding: '12px', borderRadius: '14px',
                background: 'linear-gradient(135deg, rgba(56,189,248,0.25), rgba(129,140,248,0.25))',
                border: '1px solid rgba(56,189,248,0.35)',
                boxShadow: '0 0 25px rgba(56,189,248,0.25)'
              }}>
                <KeyRound size={26} color="#38bdf8" />
              </div>
              <div>
                <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#f8fafc', margin: 0, letterSpacing: '-0.3px' }}>
                  Configuration des Clés API & Guides Illustrés
                </h1>
                <p style={{ color: '#94a3b8', fontSize: '13px', margin: '4px 0 0' }}>
                  Connectez l'IA Google Gemini et Meta Facebook Graph API avec de véritables captures d'écran et curseur animé.
                </p>
              </div>
            </div>
          </div>

          {/* Status Badges */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '7px 16px', borderRadius: '20px',
              background: config.aiKeyConfigured ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
              border: config.aiKeyConfigured ? '1px solid rgba(16,185,129,0.35)' : '1px solid rgba(245,158,11,0.35)',
              color: config.aiKeyConfigured ? '#34d399' : '#fbbf24',
              fontSize: '12px', fontWeight: 600
            }}>
              <Sparkles size={14} />
              IA : {config.aiKeyConfigured ? `${config.aiProvider.toUpperCase()} (${config.aiKeyMasked})` : 'Mode Démo interne'}
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '7px 16px', borderRadius: '20px',
              background: config.metaTokenConfigured ? 'rgba(56,189,248,0.12)' : 'rgba(148,163,184,0.12)',
              border: config.metaTokenConfigured ? '1px solid rgba(56,189,248,0.35)' : '1px solid rgba(148,163,184,0.35)',
              color: config.metaTokenConfigured ? '#38bdf8' : '#94a3b8',
              fontSize: '12px', fontWeight: 600
            }}>
              <FacebookIcon size={14} color={config.metaTokenConfigured ? '#38bdf8' : '#94a3b8'} />
              Meta Graph : {config.metaTokenConfigured ? (config.metaPageName || 'Page Connectée') : 'Non configuré'}
            </div>
          </div>
        </div>

        {/* Save notification */}
        {saveStatus && (
          <div style={{
            marginTop: '16px', padding: '12px 16px', borderRadius: '10px',
            display: 'flex', alignItems: 'center', gap: '10px',
            background: saveStatus.type === 'success' ? 'rgba(16,185,129,0.15)' : 'rgba(244,63,94,0.15)',
            border: saveStatus.type === 'success' ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(244,63,94,0.3)',
            color: saveStatus.type === 'success' ? '#34d399' : '#fb7185',
            fontSize: '13px'
          }}>
            {saveStatus.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            {saveStatus.message}
          </div>
        )}
      </div>

      {/* =========================================================================
          SECTION 1 & 2 : LES FORMULAIRES DE CONFIGURATION DES 2 CLÉS
          ========================================================================= */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: '24px' }}>

        {/* ----------------- CARTE 1 : CLÉ 1 - IA (GEMINI / OPENAI) ----------------- */}
        <div style={{
          background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                padding: '8px', borderRadius: '10px',
                background: 'rgba(129,140,248,0.15)', border: '1px solid rgba(129,140,248,0.3)'
              }}>
                <Sparkles size={20} color="#a5b4fc" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#f8fafc' }}>
                  Clé 1 : Intelligence Artificielle (IA)
                </h3>
                <span style={{ fontSize: '11px', color: '#94a3b8' }}>Google Gemini ou OpenAI</span>
              </div>
            </div>
            {config.aiKeyConfigured ? (
              <span style={{ fontSize: '11px', color: '#34d399', background: 'rgba(16,185,129,0.1)', padding: '4px 10px', borderRadius: '12px', border: '1px solid rgba(16,185,129,0.2)' }}>
                Actif ({config.aiKeyMasked})
              </span>
            ) : (
              <span style={{ fontSize: '11px', color: '#fbbf24', background: 'rgba(245,158,11,0.1)', padding: '4px 10px', borderRadius: '12px', border: '1px solid rgba(245,158,11,0.2)' }}>
                Mode Démo par défaut
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Provider Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                Fournisseur IA
              </label>
              <ModernSelect
                value={aiProvider}
                onChange={(val) => {
                  setAiProvider(val);
                  // Reset model to first of fallback list when switching provider
                  if (val === 'gemini') setAiModel('gemini-1.5-flash');
                  if (val === 'openai') setAiModel('gpt-4o-mini');
                  if (val === 'demo') setAiModel('demo-model');
                }}
                options={[
                  { value: 'gemini', label: 'Google Gemini (Recommandé & Gratuit)' },
                  { value: 'openai', label: 'OpenAI (ChatGPT)' },
                  { value: 'demo', label: 'Simulateur Démo Local (sans clé)' },
                ]}
                width="100%"
              />
            </div>

            {/* Model Selector — liste dynamique chargée depuis l'API */}
            {aiProvider !== 'demo' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#cbd5e1' }}>
                    Modèle d'inférence
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {modelsLoading && (
                      <span style={{ fontSize: '10px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{
                          width: '8px', height: '8px', borderRadius: '50%',
                          border: '1.5px solid #38bdf8', borderTopColor: 'transparent',
                          display: 'inline-block', animation: 'spin 0.8s linear infinite'
                        }} />
                        Chargement…
                      </span>
                    )}
                    {!modelsLoading && modelsSource === 'live' && (
                      <span style={{
                        fontSize: '10px', color: '#34d399',
                        background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.25)',
                        borderRadius: '8px', padding: '2px 7px', display: 'flex', alignItems: 'center', gap: '4px'
                      }}>
                        <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#34d399', display: 'inline-block' }} />
                        {availableModels.length} modèles en direct
                      </span>
                    )}
                    {!modelsLoading && modelsSource === 'default' && (
                      <span style={{ fontSize: '10px', color: '#64748b' }}>
                        Liste par défaut
                      </span>
                    )}
                  </div>
                </div>
                <ModernSelect
                  value={aiModel}
                  onChange={setAiModel}
                  options={
                    availableModels.length > 0
                      ? availableModels.map(m => ({
                          value: m.value,
                          label: m.description
                            ? `${m.value} — ${m.description.substring(0, 55)}${m.description.length > 55 ? '…' : ''}`
                            : m.value
                        }))
                      : fallbackModels(aiProvider).map(m => ({
                          value: m.value,
                          label: m.description ? `${m.value} — ${m.description}` : m.value
                        }))
                  }
                  width="100%"
                />
              </div>
            )}

            {/* API Key Input */}
            {aiProvider !== 'demo' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#cbd5e1' }}>
                    Clé Secrète API ({aiProvider === 'gemini' ? 'Google AI Studio' : 'OpenAI'})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('gemini-guide');
                      document.getElementById('guides-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    style={{ background: 'none', border: 'none', color: '#a5b4fc', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', textDecoration: 'underline' }}
                  >
                    <HelpCircle size={13} /> Voir les captures réelles annotées
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showAiKey ? 'text' : 'password'}
                    placeholder={config.aiKeyConfigured ? `Clé enregistrée (${config.aiKeyMasked}) - Saisir pour remplacer` : (aiProvider === 'gemini' ? 'Ex: AIzaSy...' : 'Ex: sk-...')}
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    style={{ ...inputStyle, paddingRight: '40px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAiKey(!showAiKey)}
                    style={{
                      position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px'
                    }}
                  >
                    {showAiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <div style={{ fontSize: '11px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {autoSaving && aiApiKey.trim() ? (
                    <span style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', border: '1.5px solid #38bdf8', borderTopColor: 'transparent', display: 'inline-block', animation: 'spin 0.8s linear infinite' }} />
                      Sauvegarde automatique…
                    </span>
                  ) : autoSaved && !aiApiKey.trim() ? (
                    <span style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <CheckCircle2 size={12} /> Clé IA enregistrée automatiquement !
                    </span>
                  ) : (
                    <span style={{ color: '#64748b' }}>
                      {aiProvider === 'gemini' ? 'Format : commence par AIzaSy. Ne sera jamais affichée en clair.' : 'Format : commence par sk-. Stockage sécurisé.'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* AI Test Result Alert */}
            {aiTestResult && (
              <div style={{
                padding: '10px 14px', borderRadius: '8px', fontSize: '12px',
                display: 'flex', alignItems: 'center', gap: '8px',
                background: aiTestResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(244,63,94,0.1)',
                border: aiTestResult.success ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(244,63,94,0.3)',
                color: aiTestResult.success ? '#34d399' : '#fb7185'
              }}>
                {aiTestResult.success ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{aiTestResult.message}</span>
              </div>
            )}

            {/* Action Buttons for AI */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={handleTestAi}
                disabled={testingAi}
                style={{
                  flex: 1, padding: '10px 14px', borderRadius: '10px',
                  background: 'rgba(129,140,248,0.12)', border: '1px solid rgba(129,140,248,0.3)',
                  color: '#c7d2fe', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  transition: 'all 0.15s ease'
                }}
              >
                <Play size={14} />
                {testingAi ? 'Vérification...' : 'Tester l\'API IA'}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  flex: 1, padding: '10px 14px', borderRadius: '10px',
                  background: 'linear-gradient(135deg, #38bdf8, #818cf8)', border: 'none',
                  color: '#070a12', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                }}
              >
                <Save size={14} />
                {saving ? 'Sauvegarde...' : 'Enregistrer Clé IA'}
              </button>
            </div>
          </div>
        </div>

        {/* ----------------- CARTE 2 : CLÉ 2 - META GRAPH API FACEBOOK ----------------- */}
        <div style={{
          background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                padding: '8px', borderRadius: '10px',
                background: 'rgba(56,189,248,0.15)', border: '1px solid rgba(56,189,248,0.3)'
              }}>
                <FacebookIcon size={20} color="#38bdf8" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#f8fafc' }}>
                  Clé 2 : Meta Graph API Facebook
                </h3>
                <span style={{ fontSize: '11px', color: '#94a3b8' }}>Jeton d'accès Page & ID</span>
              </div>
            </div>
            {config.metaTokenConfigured ? (
              <span style={{ fontSize: '11px', color: '#38bdf8', background: 'rgba(56,189,248,0.1)', padding: '4px 10px', borderRadius: '12px', border: '1px solid rgba(56,189,248,0.2)' }}>
                Page Connectée
              </span>
            ) : (
              <span style={{ fontSize: '11px', color: '#94a3b8', background: 'rgba(148,163,184,0.1)', padding: '4px 10px', borderRadius: '12px', border: '1px solid rgba(148,163,184,0.2)' }}>
                Non Connectée
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Meta Page Access Token */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: '#cbd5e1' }}>
                  Jeton d'accès de Page (Page Access Token)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('meta-guide');
                    document.getElementById('guides-section')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', textDecoration: 'underline' }}
                >
                  <HelpCircle size={13} /> Voir les captures réelles annotées
                </button>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  type={showMetaToken ? 'text' : 'password'}
                  placeholder={config.metaTokenConfigured ? `Jeton enregistré (${config.metaTokenMasked}) - Saisir pour remplacer` : 'Ex: EAABwz...'}
                  value={metaAccessToken}
                  onChange={(e) => setMetaAccessToken(e.target.value)}
                  style={{ ...inputStyle, paddingRight: '40px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowMetaToken(!showMetaToken)}
                  style={{
                    position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px'
                  }}
                >
                  {showMetaToken ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div style={{ fontSize: '11px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {autoSaving && metaAccessToken.trim() ? (
                  <span style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', border: '1.5px solid #38bdf8', borderTopColor: 'transparent', display: 'inline-block', animation: 'spin 0.8s linear infinite' }} />
                    Sauvegarde automatique…
                  </span>
                ) : autoSaved && !metaAccessToken.trim() ? (
                  <span style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <CheckCircle2 size={12} /> Jeton Meta enregistré automatiquement !
                  </span>
                ) : (
                  <span style={{ color: '#64748b' }}>
                    Jeton débutant par EAA... chiffré en base de données avec AES-256-GCM.
                  </span>
                )}
              </div>
            </div>

            {/* Page ID and Page Name (Optionnels et auto-détectés) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                  <span>ID de la Page Facebook</span>
                  <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 400 }}>(Optionnel — auto-détecté)</span>
                </label>
                <input
                  type="text"
                  placeholder="Auto-détecté via votre jeton..."
                  value={metaPageId}
                  onChange={(e) => setMetaPageId(e.target.value)}
                  style={{
                    ...inputStyle,
                    borderColor: metaTestResult && !metaTestResult.success && metaTestResult.errorTarget === 'pageId' ? '#f43f5e' : undefined
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                  <span>Nom de la Page (Libellé)</span>
                  <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 400 }}>(Optionnel — auto-détecté)</span>
                </label>
                <input
                  type="text"
                  placeholder="Auto-détecté via votre jeton..."
                  value={metaPageName}
                  onChange={(e) => setMetaPageName(e.target.value)}
                  style={{ ...inputStyle, fontFamily: 'inherit' }}
                />
              </div>
            </div>

            {/* Note explicative : ID et Nom non obligatoires */}
            <div style={{
              fontSize: '11px', color: '#94a3b8',
              background: 'rgba(56,189,248,0.04)', border: '1px solid rgba(56,189,248,0.12)',
              borderRadius: '8px', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '8px'
            }}>
              <Info size={14} color="#38bdf8" style={{ flexShrink: 0 }} />
              <span>
                <strong>Astuce :</strong> L'ID et le Nom de Page sont <strong>facultatifs</strong>. Saisissez uniquement votre Jeton d'accès de Page, ils seront détectés automatiquement !
              </span>
            </div>

            {/* Meta Test Result Alert spécialisée (distinction nette Jeton vs ID) */}
            {metaTestResult && (
              <div style={{
                padding: '12px 14px', borderRadius: '10px', fontSize: '12px',
                display: 'flex', flexDirection: 'column', gap: '8px',
                background: metaTestResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(244,63,94,0.1)',
                border: metaTestResult.success ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(244,63,94,0.3)',
                color: metaTestResult.success ? '#34d399' : '#fb7185'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  {metaTestResult.success ? (
                    <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                  ) : (
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                  )}
                  <span style={{ lineHeight: 1.5 }}>{metaTestResult.message}</span>
                </div>
                {metaTestResult.suggestedPageId && (
                  <button
                    type="button"
                    onClick={() => {
                      setMetaPageId(metaTestResult.suggestedPageId);
                      if (metaTestResult.suggestedPageName) {
                        setMetaPageName(metaTestResult.suggestedPageName);
                      }
                      setMetaTestResult(null);
                    }}
                    style={{
                      alignSelf: 'flex-start',
                      marginTop: '4px', padding: '6px 12px', borderRadius: '6px',
                      background: 'rgba(56,189,248,0.2)', border: '1px solid rgba(56,189,248,0.4)',
                      color: '#38bdf8', fontSize: '11px', fontWeight: 600, cursor: 'pointer',
                    }}
                  >
                    👉 Remplacer par l'ID réel détecté ({metaTestResult.suggestedPageId})
                  </button>
                )}
              </div>
            )}

            {/* Action Buttons for Meta */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={handleTestMeta}
                disabled={testingMeta}
                style={{
                  flex: 1, padding: '10px 14px', borderRadius: '10px',
                  background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
                  color: '#7dd3fc', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  transition: 'all 0.15s ease'
                }}
              >
                <Play size={14} />
                {testingMeta ? 'Test en cours...' : 'Tester Meta Graph API'}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  flex: 1, padding: '10px 14px', borderRadius: '10px',
                  background: 'linear-gradient(135deg, #38bdf8, #2563eb)', border: 'none',
                  color: '#ffffff', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                }}
              >
                <Save size={14} />
                {saving ? 'Sauvegarde...' : 'Enregistrer & Connecter'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          SECTION 3 : GUIDES VISUELS AVEC VRAIES CAPTURES D'ÉCRAN & CURSEUR ANIMÉ
          ========================================================================= */}
      <div id="guides-section" style={{
        background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.7) 0%, rgba(7, 10, 18, 0.9) 100%)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: '20px',
        overflow: 'hidden',
        boxShadow: '0 16px 48px rgba(0,0,0,0.45)'
      }}>
        {/* Navigation principale des Onglets de Guide */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          background: 'rgba(255, 255, 255, 0.02)', padding: '6px 8px'
        }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => { setActiveTab('meta-guide'); setMetaStep(1); }}
              style={{
                padding: '12px 20px', background: activeTab === 'meta-guide' ? 'rgba(56,189,248,0.15)' : 'transparent',
                border: activeTab === 'meta-guide' ? '1px solid rgba(56,189,248,0.3)' : '1px solid transparent',
                borderRadius: '12px', color: activeTab === 'meta-guide' ? '#38bdf8' : '#94a3b8',
                fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px',
                transition: 'all 0.15s ease'
              }}
            >
              <FacebookIcon size={18} color={activeTab === 'meta-guide' ? '#38bdf8' : '#94a3b8'} />
              Captures Réelles : Jeton Meta Graph API Facebook
            </button>
            <button
              onClick={() => { setActiveTab('gemini-guide'); setGeminiStep(1); }}
              style={{
                padding: '12px 20px', background: activeTab === 'gemini-guide' ? 'rgba(129,140,248,0.15)' : 'transparent',
                border: activeTab === 'gemini-guide' ? '1px solid rgba(129,140,248,0.3)' : '1px solid transparent',
                borderRadius: '12px', color: activeTab === 'gemini-guide' ? '#a5b4fc' : '#94a3b8',
                fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px',
                transition: 'all 0.15s ease'
              }}
            >
              <Sparkles size={18} color={activeTab === 'gemini-guide' ? '#a5b4fc' : '#94a3b8'} />
              Captures Réelles : Clé Google Gemini (Gratuit)
            </button>
          </div>

          {/* Toggle Lecture Automatique */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingRight: '12px' }}>
            <button
              onClick={() => setIsAutoPlaying(!isAutoPlaying)}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '6px 14px', borderRadius: '20px',
                background: isAutoPlaying ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.06)',
                border: isAutoPlaying ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(255,255,255,0.12)',
                color: isAutoPlaying ? '#34d399' : '#94a3b8',
                fontSize: '11px', fontWeight: 600, cursor: 'pointer'
              }}
            >
              {isAutoPlaying ? <Pause size={12} /> : <Play size={12} />}
              {isAutoPlaying ? 'Défilement Auto Actif' : 'Défilement en Pause'}
            </button>
          </div>
        </div>

        {/* -------------------------------------------------------------------
            ONGLET 1 : GUIDE META GRAPH API (6 ÉTAPES — layout vertical moderne)
            ------------------------------------------------------------------- */}
        {activeTab === 'meta-guide' && (
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

            {/* ---- Stepper horizontal compact ---- */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '0',
              background: 'rgba(255,255,255,0.025)', borderRadius: '14px',
              border: '1px solid rgba(255,255,255,0.07)', padding: '10px 14px',
              overflowX: 'auto',
            }}>
              {metaStepsList.map((st, idx) => {
                const isActive = metaStep === st.num;
                const isPassed = metaStep > st.num;
                return (
                  <div key={st.num} style={{ display: 'flex', alignItems: 'center', flex: idx < metaStepsList.length - 1 ? '1' : 'none' }}>
                    <button
                      onClick={() => { setMetaStep(st.num); setIsAutoPlaying(false); }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '7px',
                        background: isActive ? 'rgba(56,189,248,0.14)' : 'transparent',
                        border: isActive ? '1px solid rgba(56,189,248,0.4)' : '1px solid transparent',
                        padding: '7px 12px', borderRadius: '10px',
                        color: isActive ? '#38bdf8' : (isPassed ? '#34d399' : '#64748b'),
                        fontSize: '12px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <span style={{
                        width: '20px', height: '20px', borderRadius: '50%', flexShrink: 0,
                        background: isActive ? '#38bdf8' : (isPassed ? '#10b981' : 'rgba(255,255,255,0.08)'),
                        color: isActive || isPassed ? '#070a12' : '#64748b',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '10px', fontWeight: 800,
                      }}>
                        {isPassed ? '✓' : st.num}
                      </span>
                      {st.title}
                    </button>
                    {idx < metaStepsList.length - 1 && (
                      <div style={{ flex: 1, height: '1px', background: isPassed ? 'rgba(52,211,153,0.4)' : 'rgba(255,255,255,0.07)', margin: '0 4px', minWidth: '12px' }} />
                    )}
                  </div>
                );
              })}
            </div>

            {/* ---- Zone principale : Image + panneau infos vertical ---- */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0', borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.09)', background: '#080c18' }}>

              {/* Image pleine largeur */}
              <div style={{ width: '100%' }}>
                {metaStep === 1 && <RealScreenshotViewer imageSrc={metaStep1Img} alt="Meta for Developers" url="https://developers.facebook.com" cursorX="85%" cursorY="7%" cursorLabel="1. Se connecter / Mes applications" cursorColor="#38bdf8" />}
                {metaStep === 2 && <RealScreenshotViewer imageSrc={metaStep2Img} alt="Créer une app Meta" url="https://developers.facebook.com/apps/create" cursorX="48%" cursorY="44%" cursorLabel="2. Sélectionner 'Business' (Entreprise)" cursorColor="#38bdf8" />}
                {metaStep === 3 && <RealScreenshotViewer imageSrc={metaStep3Img} alt="Menu Outils Meta" url="https://developers.facebook.com/tools/explorer" cursorX="71%" cursorY="14%" cursorLabel="3. Outils › Explorateur Graph API" cursorColor="#38bdf8" />}
                {metaStep === 4 && <RealScreenshotViewer imageSrc={metaStep4Img} alt="Graph API Explorer" url="https://developers.facebook.com/tools/explorer" cursorX="80%" cursorY="38%" cursorLabel="4. Choisir votre Page Facebook" cursorColor="#38bdf8" />}
                {metaStep === 5 && <RealScreenshotViewer imageSrc={metaStep5Img} alt="Générer le jeton" url="https://developers.facebook.com/tools/explorer" cursorX="80%" cursorY="68%" cursorLabel="5. Clic sur 'Generate Access Token'" cursorColor="#38bdf8" />}
                {metaStep === 6 && <RealScreenshotViewer imageSrc={metaStep6Img} alt="Page ID Facebook" url="https://www.facebook.com › À propos › Transparence" cursorX="35%" cursorY="66%" cursorLabel="6. Copier l'ID numérique de votre Page" cursorColor="#38bdf8" />}
              </div>

              {/* Panneau d'explication sous l'image */}
              <div style={{
                padding: '22px 24px 20px',
                background: 'linear-gradient(180deg, #0d1526 0%, #080c18 100%)',
                borderTop: '1px solid rgba(255,255,255,0.07)',
                display: 'flex', flexDirection: 'column', gap: '14px',
              }}>
                {/* Titre de l'étape */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '32px', height: '32px', borderRadius: '50%', flexShrink: 0,
                    background: 'linear-gradient(135deg, #38bdf8, #2563eb)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '13px', fontWeight: 800, color: '#fff',
                    boxShadow: '0 0 16px rgba(56,189,248,0.4)',
                  }}>
                    {metaStep}
                  </div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#f1f5f9' }}>
                    {metaStep === 1 && "Accéder au Portail Meta for Developers"}
                    {metaStep === 2 && "Créer une Application type 'Business'"}
                    {metaStep === 3 && "Ouvrir l'Explorateur Graph API"}
                    {metaStep === 4 && "Sélectionner la Page & ajouter les Permissions"}
                    {metaStep === 5 && "Générer le Page Access Token (EAA...)"}
                    {metaStep === 6 && "Récupérer l'ID de votre Page Facebook"}
                  </h3>
                </div>

                {/* Description */}
                <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: 1.65, margin: 0 }}>
                  {metaStep === 1 && "Rendez-vous sur le site officiel developers.facebook.com. Connectez-vous avec le compte Facebook administrateur de votre Page commerciale, puis cliquez sur 'Mes applications' en haut à droite."}
                  {metaStep === 2 && "Créez une application et sélectionnez impérativement le type 'Business' (Entreprise). C'est le seul type autorisant la gestion des Pages Facebook, les publications et la messagerie Messenger."}
                  {metaStep === 3 && "Dans la barre de menu supérieure, cliquez sur 'Outils' puis 'Explorateur Graph API'. C'est l'environnement officiel Meta pour générer vos jetons d'accès et tester vos requêtes."}
                  {metaStep === 4 && "Dans le volet latéral droit, sous 'User or Page', sélectionnez votre Page Facebook (pas votre profil). Ajoutez ensuite les 4 permissions nécessaires (copiez-les ci-dessous)."}
                  {metaStep === 5 && "Cliquez sur 'Generate Access Token'. Validez la confirmation Facebook. Le jeton commençant par 'EAA...' apparaît : copiez-le et collez-le dans le formulaire Clé 2 ci-dessus."}
                  {metaStep === 6 && "Sur Facebook, allez sur votre Page › À propos › Transparence de la Page. Votre ID numérique (ex: 10987654321) s'y trouve. Copiez-le dans le champ 'ID de la Page Facebook'."}
                </p>

                {/* Permissions à copier (étape 4) */}
                {metaStep === 4 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Permissions requises — cliquer pour copier :
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '8px' }}>
                      {['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_messaging'].map((p) => (
                        <button
                          key={p}
                          onClick={() => copyToClipboard(p, p)}
                          style={{
                            padding: '8px 12px', borderRadius: '8px',
                            background: copiedKey === p ? 'rgba(52,211,153,0.1)' : 'rgba(56,189,248,0.07)',
                            border: copiedKey === p ? '1px solid rgba(52,211,153,0.4)' : '1px solid rgba(56,189,248,0.2)',
                            color: copiedKey === p ? '#34d399' : '#7dd3fc',
                            fontSize: '11px', fontFamily: 'JetBrains Mono, monospace', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <span>{p}</span>
                          {copiedKey === p ? <Check size={13} color="#34d399" /> : <Copy size={13} color="#38bdf8" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Info box */}
                <div style={{
                  padding: '11px 14px', borderRadius: '10px',
                  background: 'rgba(56,189,248,0.05)', border: '1px solid rgba(56,189,248,0.15)',
                  display: 'flex', gap: '10px', alignItems: 'flex-start',
                }}>
                  <Info size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: '1px' }} />
                  <div style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.5 }}>
                    <strong style={{ color: '#cbd5e1' }}>Astuce Pro :</strong> Les jetons de test expirent en quelques heures. Prolongez à 60 jours via le{' '}
                    <a href="https://developers.facebook.com/tools/debug/accesstoken" target="_blank" rel="noreferrer" style={{ color: '#38bdf8', textDecoration: 'underline' }}>Débogueur de jeton d'accès</a>.
                  </div>
                </div>

                {/* Navigation */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px',
                  paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.06)',
                }}>
                  <button
                    onClick={() => { setMetaStep((p) => Math.max(1, p - 1)); setIsAutoPlaying(false); }}
                    disabled={metaStep === 1}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '9px 18px', borderRadius: '10px',
                      background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.09)',
                      color: metaStep === 1 ? '#334155' : '#94a3b8',
                      fontSize: '12px', fontWeight: 600, cursor: metaStep === 1 ? 'not-allowed' : 'pointer',
                      flexShrink: 0,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <ChevronLeft size={15} /> Étape précédente
                  </button>

                  <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noreferrer" style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    color: '#38bdf8', fontSize: '12px', fontWeight: 600, textDecoration: 'none',
                    padding: '8px 16px', borderRadius: '10px',
                    border: '1px solid rgba(56,189,248,0.25)', background: 'rgba(56,189,248,0.08)',
                    whiteSpace: 'nowrap', flexShrink: 0,
                    transition: 'all 0.15s ease',
                  }}>
                    Ouvrir Graph Explorer <ExternalLink size={13} />
                  </a>

                  <button
                    onClick={() => { setMetaStep((p) => Math.min(6, p + 1)); setIsAutoPlaying(false); }}
                    disabled={metaStep === 6}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '9px 20px', borderRadius: '10px',
                      background: metaStep === 6 ? 'rgba(255,255,255,0.05)' : 'linear-gradient(135deg, #38bdf8, #2563eb)',
                      border: metaStep === 6 ? '1px solid rgba(255,255,255,0.09)' : 'none',
                      color: metaStep === 6 ? '#334155' : '#fff',
                      fontSize: '12px', fontWeight: 700, cursor: metaStep === 6 ? 'not-allowed' : 'pointer',
                      boxShadow: metaStep === 6 ? 'none' : '0 4px 16px rgba(56,189,248,0.3)',
                      flexShrink: 0,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    Étape suivante <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* -------------------------------------------------------------------
            ONGLET 2 : GUIDE GOOGLE GEMINI (3 ÉTAPES — layout vertical moderne)
            ------------------------------------------------------------------- */}
        {activeTab === 'gemini-guide' && (
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

            {/* ---- Stepper horizontal compact ---- */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '0',
              background: 'rgba(255,255,255,0.025)', borderRadius: '14px',
              border: '1px solid rgba(255,255,255,0.07)', padding: '10px 14px',
              overflowX: 'auto',
            }}>
              {geminiStepsList.map((st, idx) => {
                const isActive = geminiStep === st.num;
                const isPassed = geminiStep > st.num;
                return (
                  <div key={st.num} style={{ display: 'flex', alignItems: 'center', flex: idx < geminiStepsList.length - 1 ? '1' : 'none' }}>
                    <button
                      onClick={() => { setGeminiStep(st.num); setIsAutoPlaying(false); }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '7px',
                        background: isActive ? 'rgba(129,140,248,0.14)' : 'transparent',
                        border: isActive ? '1px solid rgba(129,140,248,0.4)' : '1px solid transparent',
                        padding: '7px 12px', borderRadius: '10px',
                        color: isActive ? '#a5b4fc' : (isPassed ? '#34d399' : '#64748b'),
                        fontSize: '12px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <span style={{
                        width: '20px', height: '20px', borderRadius: '50%', flexShrink: 0,
                        background: isActive ? '#818cf8' : (isPassed ? '#10b981' : 'rgba(255,255,255,0.08)'),
                        color: isActive || isPassed ? '#070a12' : '#64748b',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '10px', fontWeight: 800,
                      }}>
                        {isPassed ? '✓' : st.num}
                      </span>
                      {st.title}
                    </button>
                    {idx < geminiStepsList.length - 1 && (
                      <div style={{ flex: 1, height: '1px', background: isPassed ? 'rgba(52,211,153,0.4)' : 'rgba(255,255,255,0.07)', margin: '0 4px', minWidth: '12px' }} />
                    )}
                  </div>
                );
              })}
            </div>

            {/* ---- Zone principale : Image + panneau infos vertical ---- */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0', borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.09)', background: '#080c18' }}>

              {/* Image pleine largeur */}
              <div style={{ width: '100%' }}>
                {geminiStep === 1 && <RealScreenshotViewer imageSrc={geminiStep1Img} alt="Google AI Studio" url="https://aistudio.google.com" cursorX="85%" cursorY="7%" cursorLabel="1. Se connecter avec votre compte Google" cursorColor="#818cf8" />}
                {geminiStep === 2 && <RealScreenshotViewer imageSrc={geminiStep2Img} alt="Get API Key" url="https://aistudio.google.com/app/apikey" cursorX="13%" cursorY="36%" cursorLabel="2. Clic sur 'Get API key' dans le menu" cursorColor="#818cf8" />}
                {geminiStep === 3 && <RealScreenshotViewer imageSrc={geminiStep3Img} alt="Créer clé API Gemini" url="https://aistudio.google.com/app/apikey" cursorX="26%" cursorY="38%" cursorLabel="3. Clic sur '+ Create API key'" cursorColor="#818cf8" />}
              </div>

              {/* Panneau d'explication sous l'image */}
              <div style={{
                padding: '22px 24px 20px',
                background: 'linear-gradient(180deg, #0d1526 0%, #080c18 100%)',
                borderTop: '1px solid rgba(255,255,255,0.07)',
                display: 'flex', flexDirection: 'column', gap: '14px',
              }}>
                {/* Titre de l'étape */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '32px', height: '32px', borderRadius: '50%', flexShrink: 0,
                    background: 'linear-gradient(135deg, #818cf8, #6366f1)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '13px', fontWeight: 800, color: '#fff',
                    boxShadow: '0 0 16px rgba(129,140,248,0.4)',
                  }}>
                    {geminiStep}
                  </div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#f1f5f9' }}>
                    {geminiStep === 1 && "Rendez-vous sur Google AI Studio"}
                    {geminiStep === 2 && "Accédez à l'onglet 'Get API key'"}
                    {geminiStep === 3 && "Créez et copiez votre clé d'API Gemini"}
                  </h3>
                </div>

                {/* Description */}
                <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: 1.65, margin: 0 }}>
                  {geminiStep === 1 && "Google met à disposition son infrastructure d'intelligence artificielle gratuitement sur aistudio.google.com. Connectez-vous avec n'importe quel compte Google — aucun moyen de paiement requis."}
                  {geminiStep === 2 && "Dans le menu latéral gauche, cliquez sur 'Get API key'. La page listant vos clés s'ouvre. Aucune carte bancaire n'est requise pour le quota gratuit qui inclut 15 requêtes/minute avec gemini-1.5-flash."}
                  {geminiStep === 3 && "Cliquez sur '+ Create API key', choisissez un projet ou créez-en un. La chaîne commençant par 'AIzaSy...' s'affiche. Copiez-la intégralement et collez-la dans le formulaire 'Clé 1' ci-dessus."}
                </p>

                {/* Info box */}
                <div style={{
                  padding: '11px 14px', borderRadius: '10px',
                  background: 'rgba(129,140,248,0.06)', border: '1px solid rgba(129,140,248,0.15)',
                  display: 'flex', gap: '10px', alignItems: 'flex-start',
                }}>
                  <Sparkles size={15} color="#a5b4fc" style={{ flexShrink: 0, marginTop: '1px' }} />
                  <div style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.5 }}>
                    <strong style={{ color: '#cbd5e1' }}>Avantage Gemini :</strong> Le modèle <code style={{ color: '#a5b4fc', fontFamily: 'JetBrains Mono, monospace', fontSize: '11px' }}>gemini-1.5-flash</code> offre <strong style={{ color: '#cbd5e1' }}>15 req/min</strong> et <strong style={{ color: '#cbd5e1' }}>1 million de tokens</strong> gratuitement.
                  </div>
                </div>

                {/* Navigation */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px',
                  paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.06)',
                }}>
                  <button
                    onClick={() => { setGeminiStep((p) => Math.max(1, p - 1)); setIsAutoPlaying(false); }}
                    disabled={geminiStep === 1}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '9px 18px', borderRadius: '10px',
                      background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.09)',
                      color: geminiStep === 1 ? '#334155' : '#94a3b8',
                      fontSize: '12px', fontWeight: 600, cursor: geminiStep === 1 ? 'not-allowed' : 'pointer',
                      flexShrink: 0,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <ChevronLeft size={15} /> Étape précédente
                  </button>

                  <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    color: '#a5b4fc', fontSize: '12px', fontWeight: 600, textDecoration: 'none',
                    padding: '8px 16px', borderRadius: '10px',
                    border: '1px solid rgba(129,140,248,0.25)', background: 'rgba(129,140,248,0.08)',
                    whiteSpace: 'nowrap', flexShrink: 0,
                    transition: 'all 0.15s ease',
                  }}>
                    Ouvrir AI Studio <ExternalLink size={13} />
                  </a>

                  <button
                    onClick={() => { setGeminiStep((p) => Math.min(3, p + 1)); setIsAutoPlaying(false); }}
                    disabled={geminiStep === 3}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '9px 20px', borderRadius: '10px',
                      background: geminiStep === 3 ? 'rgba(255,255,255,0.05)' : 'linear-gradient(135deg, #818cf8, #6366f1)',
                      border: geminiStep === 3 ? '1px solid rgba(255,255,255,0.09)' : 'none',
                      color: geminiStep === 3 ? '#334155' : '#fff',
                      fontSize: '12px', fontWeight: 700, cursor: geminiStep === 3 ? 'not-allowed' : 'pointer',
                      boxShadow: geminiStep === 3 ? 'none' : '0 4px 16px rgba(129,140,248,0.3)',
                      flexShrink: 0,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    Étape suivante <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

    </div>
  );
}
