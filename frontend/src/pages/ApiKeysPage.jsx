import { useState, useEffect } from 'react';
import { keysApi } from '../api/keysApi';
import {
  KeyRound, Sparkles, Eye, EyeOff, CheckCircle2,
  AlertCircle, ExternalLink, HelpCircle, Save, Play, ShieldCheck,
  ChevronDown, ChevronUp, Copy, Check, Info, Cpu, Layers,
  ChevronLeft, ChevronRight, Pause, MousePointer, ShieldAlert,
  ArrowRight, Globe, Lock, Terminal, Wrench
} from 'lucide-react';

const FacebookIcon = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

// -------------------------------------------------------------
// COMPOSANT CURSEUR ANIMÉ (ANIMATED MOUSE CURSOR)
// -------------------------------------------------------------
function AnimatedCursor({ x = '50%', y = '50%', label = 'Cliquer ici', color = '#38bdf8' }) {
  return (
    <div style={{
      position: 'absolute',
      left: x,
      top: y,
      pointerEvents: 'none',
      zIndex: 40,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      animation: 'cursorClickAnim 2.4s infinite ease-in-out',
      transition: 'left 0.4s ease, top 0.4s ease'
    }}>
      <div style={{ position: 'relative' }}>
        {/* Curseur souris SVG haute précision */}
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" style={{ filter: 'drop-shadow(0 3px 8px rgba(0,0,0,0.75))' }}>
          <path
            d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87a.5.5 0 0 0 .35-.85L6.35 2.85a.5.5 0 0 0-.85.36z"
            fill={color}
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        {/* Onde de clic animée (Ripple effect) */}
        <span className="cursor-ripple" style={{ borderColor: color }} />
      </div>

      {label && (
        <div style={{
          marginTop: '2px', marginLeft: '14px',
          background: 'rgba(15, 23, 42, 0.95)',
          border: `1.5px solid ${color}`,
          borderRadius: '8px',
          padding: '4px 10px',
          color: '#ffffff',
          fontSize: '11px',
          fontWeight: 700,
          boxShadow: '0 6px 16px rgba(0,0,0,0.6)',
          whiteSpace: 'nowrap',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          letterSpacing: '0.2px'
        }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: color, display: 'inline-block' }} />
          {label}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// COMPOSANT CADRE NAVIGATEUR (BROWSER WINDOW FRAME)
// -------------------------------------------------------------
function BrowserFrame({ url, children }) {
  return (
    <div style={{
      borderRadius: '12px',
      overflow: 'hidden',
      background: '#090d16',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      boxShadow: '0 12px 36px rgba(0, 0, 0, 0.45)',
      position: 'relative',
      minHeight: '340px',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Barre d'en-tête du navigateur */}
      <div style={{
        background: '#111827',
        padding: '8px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
      }}>
        {/* Boutons fenêtre */}
        <div style={{ display: 'flex', gap: '6px' }}>
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }} />
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
        </div>

        {/* Barre d'URL */}
        <div style={{
          flex: 1,
          maxWidth: '520px',
          margin: '0 auto',
          background: 'rgba(255, 255, 255, 0.05)',
          borderRadius: '6px',
          padding: '4px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '11px',
          color: '#94a3b8',
          border: '1px solid rgba(255, 255, 255, 0.06)'
        }}>
          <Lock size={12} color="#10b981" />
          <span style={{ color: '#e2e8f0', fontFamily: 'monospace' }}>{url}</span>
        </div>
      </div>

      {/* Contenu visuel simulé */}
      <div style={{ position: 'relative', flex: 1, padding: '20px', overflow: 'hidden' }}>
        {children}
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

  const [metaAccessToken, setMetaAccessToken] = useState('');
  const [metaPageId, setMetaPageId] = useState('');
  const [metaPageName, setMetaPageName] = useState('');
  const [showMetaToken, setShowMetaToken] = useState(false);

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
      const res = await keysApi.testAi({
        provider: aiProvider,
        apiKey: aiApiKey,
        model: aiModel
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
      if (res.success && res.pageName && !metaPageName) {
        setMetaPageName(res.pageName);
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
    { num: 1, title: 'Connexion Meta Dev' },
    { num: 2, title: 'Créer App Entreprise' },
    { num: 3, title: 'Explorateur Graph API' },
    { num: 4, title: 'Sélection Page & Permissions' },
    { num: 5, title: 'Générer Page Token (EAA...)' },
    { num: 6, title: 'Trouver Page ID' }
  ];

  // Liste des étapes pour Gemini API
  const geminiStepsList = [
    { num: 1, title: 'Google AI Studio' },
    { num: 2, title: 'Menu "Get API key"' },
    { num: 3, title: 'Créer & Copier Clé' }
  ];

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      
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
                  Configuration des Clés API & Guides Interactifs
                </h1>
                <p style={{ color: '#94a3b8', fontSize: '13px', margin: '4px 0 0' }}>
                  Renseignez vos deux clés (IA Gemini & Meta Facebook Graph API) avec le guide visuel animé pas-à-pas.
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
              <select
                value={aiProvider}
                onChange={(e) => {
                  setAiProvider(e.target.value);
                  if (e.target.value === 'gemini') setAiModel('gemini-1.5-flash');
                  if (e.target.value === 'openai') setAiModel('gpt-4o-mini');
                }}
                style={{ ...inputStyle, fontFamily: 'inherit', cursor: 'pointer' }}
              >
                <option value="gemini" style={{ background: '#0f172a' }}>Google Gemini (Recommandé & Gratuit)</option>
                <option value="openai" style={{ background: '#0f172a' }}>OpenAI (ChatGPT)</option>
                <option value="demo" style={{ background: '#0f172a' }}>Simulateur Démo Local (sans clé)</option>
              </select>
            </div>

            {/* Model Selector */}
            {aiProvider !== 'demo' && (
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                  Modèle d'inférence
                </label>
                <select
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  style={{ ...inputStyle, fontFamily: 'inherit', cursor: 'pointer' }}
                >
                  {aiProvider === 'gemini' ? (
                    <>
                      <option value="gemini-1.5-flash" style={{ background: '#0f172a' }}>gemini-1.5-flash (Ultra rapide & Recommandé)</option>
                      <option value="gemini-2.0-flash" style={{ background: '#0f172a' }}>gemini-2.0-flash (Nouvelle génération)</option>
                      <option value="gemini-1.5-pro" style={{ background: '#0f172a' }}>gemini-1.5-pro (Raisonnement avancé)</option>
                    </>
                  ) : (
                    <>
                      <option value="gpt-4o-mini" style={{ background: '#0f172a' }}>gpt-4o-mini (Économique & Efficace)</option>
                      <option value="gpt-4o" style={{ background: '#0f172a' }}>gpt-4o (Modèle complet)</option>
                    </>
                  )}
                </select>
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
                    <HelpCircle size={13} /> Voir le guide visuel animé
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
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                  {aiProvider === 'gemini' ? 'Format : commence par AIzaSy. Ne sera jamais affichée en clair.' : 'Format : commence par sk-. Stockage sécurisé.'}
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
                  <HelpCircle size={13} /> Voir le guide visuel animé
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
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                Jeton débutant par EAA... chiffré en base de données avec AES-256-GCM.
              </div>
            </div>

            {/* Page ID and Page Name */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                  ID de la Page Facebook
                </label>
                <input
                  type="text"
                  placeholder="Ex: 10482910398274"
                  value={metaPageId}
                  onChange={(e) => setMetaPageId(e.target.value)}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                  Nom de la Page (Libellé)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Ma Boutique FB"
                  value={metaPageName}
                  onChange={(e) => setMetaPageName(e.target.value)}
                  style={{ ...inputStyle, fontFamily: 'inherit' }}
                />
              </div>
            </div>

            {/* Meta Test Result Alert */}
            {metaTestResult && (
              <div style={{
                padding: '10px 14px', borderRadius: '8px', fontSize: '12px',
                display: 'flex', alignItems: 'center', gap: '8px',
                background: metaTestResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(244,63,94,0.1)',
                border: metaTestResult.success ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(244,63,94,0.3)',
                color: metaTestResult.success ? '#34d399' : '#fb7185'
              }}>
                {metaTestResult.success ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{metaTestResult.message}</span>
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
          SECTION 3 : GUIDES VISUELS INTERACTIFS AVEC IMAGES & CURSEUR ANIMÉ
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
              Guide Visuel Animé : Jeton Meta Graph API Facebook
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
              Guide Visuel Animé : Clé Google Gemini (Gratuit)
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
            ONGLET 1 : GUIDE META GRAPH API (6 ÉTAPES VISUELLES & CURSEUR ANIMÉ)
            ------------------------------------------------------------------- */}
        {activeTab === 'meta-guide' && (
          <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Stepper Timeline */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: 'rgba(255,255,255,0.02)', padding: '12px 18px', borderRadius: '14px',
              border: '1px solid rgba(255,255,255,0.06)', overflowX: 'auto', gap: '12px'
            }}>
              {metaStepsList.map((st) => {
                const isActive = metaStep === st.num;
                const isPassed = metaStep > st.num;
                return (
                  <button
                    key={st.num}
                    onClick={() => { setMetaStep(st.num); setIsAutoPlaying(false); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      background: isActive ? 'rgba(56,189,248,0.15)' : 'transparent',
                      border: isActive ? '1px solid rgba(56,189,248,0.4)' : '1px solid transparent',
                      padding: '8px 14px', borderRadius: '10px',
                      color: isActive ? '#38bdf8' : (isPassed ? '#34d399' : '#94a3b8'),
                      fontSize: '12px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'
                    }}
                  >
                    <span style={{
                      width: '22px', height: '22px', borderRadius: '50%',
                      background: isActive ? '#38bdf8' : (isPassed ? '#10b981' : 'rgba(255,255,255,0.1)'),
                      color: isActive || isPassed ? '#070a12' : '#cbd5e1',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '11px', fontWeight: 800
                    }}>
                      {isPassed ? '✓' : st.num}
                    </span>
                    {st.title}
                  </button>
                );
              })}
            </div>

            {/* Zone Principale : Simulateur Visuel avec Curseur Animé */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '24px', alignItems: 'stretch' }}>
              
              {/* Colonne Gauche : Écran Visuel Interactif (Mockup avec Curseur Animé) */}
              <div>
                {/* Étape 1 : Connexion Meta Dev */}
                {metaStep === 1 && (
                  <BrowserFrame url="https://developers.facebook.com">
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '18px' }}>
                      {/* Simulated Meta Header */}
                      <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '12px 18px', background: '#1e293b', borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.08)'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ fontSize: '18px', fontWeight: 800, color: '#38bdf8' }}>∞ Meta</span>
                          <span style={{ fontSize: '12px', color: '#94a3b8', borderLeft: '1px solid rgba(255,255,255,0.15)', paddingLeft: '10px' }}>for Developers</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                          <span style={{ fontSize: '12px', color: '#cbd5e1' }}>Docs</span>
                          <span style={{ fontSize: '12px', color: '#cbd5e1' }}>Outils</span>
                          {/* Cible cliquée : Bouton Mes Applications */}
                          <div style={{
                            padding: '8px 16px', borderRadius: '8px',
                            background: '#2563eb', color: '#ffffff', fontSize: '12px', fontWeight: 700,
                            animation: 'buttonPulseHighlight 2.4s infinite ease-in-out',
                            border: '1px solid rgba(255,255,255,0.3)'
                          }}>
                            Mes applications
                          </div>
                        </div>
                      </div>

                      {/* Simulated Hero Banner */}
                      <div style={{
                        padding: '30px 24px', background: 'linear-gradient(135deg, rgba(37,99,235,0.15) 0%, rgba(56,189,248,0.08) 100%)',
                        borderRadius: '12px', border: '1px solid rgba(56,189,248,0.2)', textAlign: 'center'
                      }}>
                        <h4 style={{ margin: '0 0 8px', fontSize: '17px', color: '#f8fafc', fontWeight: 700 }}>
                          Construisez avec la plateforme Meta
                        </h4>
                        <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>
                          Connectez vos pages Facebook, Messenger et WhatsApp à vos automatisations IA.
                        </p>
                      </div>

                      {/* Curseur animé pointant sur "Mes applications" */}
                      <AnimatedCursor x="78%" y="15px" label="1. Cliquer sur Mes applications" color="#38bdf8" />
                    </div>
                  </BrowserFrame>
                )}

                {/* Étape 2 : Créer App Entreprise */}
                {metaStep === 2 && (
                  <BrowserFrame url="https://developers.facebook.com/apps/create">
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '16px' }}>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: '#f8fafc' }}>
                        Sélectionnez un type d'application :
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        {/* Option 1 : Consommateur */}
                        <div style={{
                          padding: '14px', borderRadius: '10px', background: 'rgba(255,255,255,0.02)',
                          border: '1px solid rgba(255,255,255,0.08)', opacity: 0.6
                        }}>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#94a3b8' }}>Consommateur</div>
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Connexion utilisateur grand public</div>
                        </div>

                        {/* Option 2 : Entreprise (CIBLÉE PAR LE CURSEUR) */}
                        <div style={{
                          padding: '14px', borderRadius: '10px', background: 'rgba(56,189,248,0.12)',
                          border: '2px solid #38bdf8', animation: 'targetGlowPulse 2.4s infinite ease-in-out'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#38bdf8' }}>✓ Entreprise (Business)</span>
                            <span style={{ fontSize: '10px', background: '#38bdf8', color: '#070a12', padding: '2px 6px', borderRadius: '4px', fontWeight: 800 }}>RECOMMANDÉ</span>
                          </div>
                          <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '6px' }}>
                            Gestion des Pages Facebook, publication de posts et messagerie automatisée.
                          </div>
                        </div>
                      </div>

                      {/* Nom de l'application */}
                      <div style={{
                        marginTop: '8px', padding: '12px', background: 'rgba(255,255,255,0.03)',
                        borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)'
                      }}>
                        <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>Nom de l'application :</div>
                        <div style={{ fontSize: '13px', color: '#38bdf8', fontFamily: 'monospace' }}>PagePilot-Integration</div>
                      </div>

                      {/* Bouton Suivant */}
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
                        <div style={{
                          padding: '8px 20px', borderRadius: '8px', background: '#2563eb',
                          color: '#ffffff', fontSize: '12px', fontWeight: 700
                        }}>
                          Suivant &gt;
                        </div>
                      </div>

                      {/* Curseur animé pointant sur la carte Entreprise */}
                      <AnimatedCursor x="65%" y="60px" label="2. Sélectionner Entreprise" color="#38bdf8" />
                    </div>
                  </BrowserFrame>
                )}

                {/* Étape 3 : Explorateur Graph API */}
                {metaStep === 3 && (
                  <BrowserFrame url="https://developers.facebook.com/tools/explorer">
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '16px' }}>
                      {/* Nav avec Outils ouvert */}
                      <div style={{
                        display: 'flex', alignItems: 'center', gap: '20px',
                        padding: '10px 16px', background: '#1e293b', borderRadius: '8px'
                      }}>
                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>Mes Apps</span>
                        <span style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700, borderBottom: '2px solid #38bdf8', paddingBottom: '4px' }}>
                          Outils ▾
                        </span>
                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>Documentation</span>
                      </div>

                      {/* Menu déroulant Outils simulé */}
                      <div style={{
                        width: '280px', background: '#0f172a', borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.15)', padding: '8px',
                        boxShadow: '0 12px 30px rgba(0,0,0,0.6)'
                      }}>
                        <div style={{ padding: '8px 12px', fontSize: '12px', color: '#94a3b8' }}>Débogueur de partage</div>
                        {/* Cible surbrillance : Explorateur Graph API */}
                        <div style={{
                          padding: '10px 12px', fontSize: '12px', color: '#ffffff', background: 'rgba(56,189,248,0.2)',
                          borderRadius: '6px', fontWeight: 700, border: '1px solid #38bdf8',
                          animation: 'buttonPulseHighlight 2.4s infinite ease-in-out',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                        }}>
                          <span>⚡ Explorateur Graph API</span>
                          <span style={{ fontSize: '10px', color: '#38bdf8' }}>Ouvrir</span>
                        </div>
                        <div style={{ padding: '8px 12px', fontSize: '12px', color: '#94a3b8' }}>Débogueur de jeton d'accès</div>
                      </div>

                      {/* Curseur animé sur "Explorateur Graph API" */}
                      <AnimatedCursor x="120px" y="85px" label="3. Cliquer sur Explorateur Graph API" color="#38bdf8" />
                    </div>
                  </BrowserFrame>
                )}

                {/* Étape 4 : Sélection Page & Permissions */}
                {metaStep === 4 && (
                  <BrowserFrame url="https://developers.facebook.com/tools/explorer/?method=GET">
                    <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '14px', height: '100%' }}>
                      {/* Panneau gauche : Requête */}
                      <div style={{
                        background: 'rgba(255,255,255,0.02)', borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.08)', padding: '12px'
                      }}>
                        <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '8px' }}>Requête Graph API :</div>
                        <div style={{
                          display: 'flex', alignItems: 'center', gap: '8px',
                          background: '#0f172a', padding: '6px 10px', borderRadius: '6px',
                          border: '1px solid rgba(255,255,255,0.1)', fontSize: '12px', fontFamily: 'monospace'
                        }}>
                          <span style={{ color: '#38bdf8', fontWeight: 700 }}>GET</span>
                          <span style={{ color: '#f8fafc' }}>/v27.0/me/accounts</span>
                        </div>
                      </div>

                      {/* Panneau droit : Sélection de Page & Permissions */}
                      <div style={{
                        background: 'rgba(255,255,255,0.03)', borderRadius: '10px',
                        border: '1px solid rgba(56,189,248,0.3)', padding: '14px',
                        display: 'flex', flexDirection: 'column', gap: '10px'
                      }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8' }}>UTILISATEUR OU PAGE :</div>
                        
                        {/* Sélecteur de page Facebook ciblé */}
                        <div style={{
                          padding: '8px 10px', borderRadius: '6px', background: 'rgba(56,189,248,0.15)',
                          border: '1.5px solid #38bdf8', color: '#ffffff', fontSize: '12px', fontWeight: 700,
                          animation: 'targetGlowPulse 2.4s infinite ease-in-out'
                        }}>
                          🚩 Ma Boutique Facebook
                        </div>

                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginTop: '6px' }}>AUTORISATIONS :</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <span style={{ fontSize: '10px', color: '#34d399', background: 'rgba(16,185,129,0.1)', padding: '2px 6px', borderRadius: '4px' }}>✓ pages_show_list</span>
                          <span style={{ fontSize: '10px', color: '#34d399', background: 'rgba(16,185,129,0.1)', padding: '2px 6px', borderRadius: '4px' }}>✓ pages_read_engagement</span>
                          <span style={{ fontSize: '10px', color: '#34d399', background: 'rgba(16,185,129,0.1)', padding: '2px 6px', borderRadius: '4px' }}>✓ pages_manage_posts</span>
                          <span style={{ fontSize: '10px', color: '#34d399', background: 'rgba(16,185,129,0.1)', padding: '2px 6px', borderRadius: '4px' }}>✓ pages_messaging</span>
                        </div>
                      </div>

                      {/* Curseur animé sur le sélecteur de page */}
                      <AnimatedCursor x="58%" y="45px" label="4. Choisir la Page (non profil personnel)" color="#38bdf8" />
                    </div>
                  </BrowserFrame>
                )}

                {/* Étape 5 : Générer Page Token */}
                {metaStep === 5 && (
                  <BrowserFrame url="https://developers.facebook.com/tools/explorer">
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '18px', justifyContent: 'center' }}>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '12px' }}>
                          Générez le jeton d'accès réservé à votre Page Facebook :
                        </div>

                        {/* Bouton bleu clignotant Générer un jeton */}
                        <div style={{
                          display: 'inline-flex', alignItems: 'center', gap: '8px',
                          padding: '12px 28px', borderRadius: '10px',
                          background: 'linear-gradient(135deg, #2563eb, #38bdf8)',
                          color: '#ffffff', fontSize: '13px', fontWeight: 800,
                          animation: 'buttonPulseHighlight 2.4s infinite ease-in-out',
                          boxShadow: '0 0 25px rgba(56,189,248,0.4)', border: '1px solid rgba(255,255,255,0.4)'
                        }}>
                          ⚡ Générer un jeton d'accès (Generate Access Token)
                        </div>
                      </div>

                      {/* Jeton généré qui apparaît */}
                      <div style={{
                        background: '#0f172a', borderRadius: '10px', padding: '14px',
                        border: '1.5px solid #10b981', display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                      }}>
                        <div>
                          <div style={{ fontSize: '11px', color: '#34d399', fontWeight: 700, marginBottom: '2px' }}>
                            ✓ JETON DE PAGE GÉNÉRÉ :
                          </div>
                          <div style={{ fontSize: '13px', color: '#f8fafc', fontFamily: 'monospace' }}>
                            EAABwz98AZA78BO...K9876QWE
                          </div>
                        </div>
                        <span style={{ fontSize: '11px', background: '#10b981', color: '#070a12', padding: '4px 10px', borderRadius: '6px', fontWeight: 800 }}>
                          Copier
                        </span>
                      </div>

                      {/* Curseur animé sur le bouton Générer */}
                      <AnimatedCursor x="48%" y="35px" label="5. Cliquer pour Générer le Jeton" color="#38bdf8" />
                    </div>
                  </BrowserFrame>
                )}

                {/* Étape 6 : Trouver Page ID */}
                {metaStep === 6 && (
                  <BrowserFrame url="https://www.facebook.com/maboutique">
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '14px' }}>
                      {/* Entête de page Facebook */}
                      <div style={{
                        display: 'flex', alignItems: 'center', gap: '14px',
                        padding: '12px', background: 'rgba(255,255,255,0.03)', borderRadius: '10px'
                      }}>
                        <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
                          BP
                        </div>
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 700, color: '#f8fafc' }}>Boutique Officielle Facebook</div>
                          <div style={{ fontSize: '11px', color: '#94a3b8' }}>facebook.com/profile.php?id=10987654321</div>
                        </div>
                      </div>

                      {/* Onglet À Propos & Transparence */}
                      <div style={{
                        background: '#0f172a', borderRadius: '10px', padding: '16px',
                        border: '1.5px solid #38bdf8', animation: 'targetGlowPulse 2.4s infinite ease-in-out'
                      }}>
                        <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '6px' }}>Transparence de la page :</div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '13px', fontWeight: 600, color: '#cbd5e1' }}>Identifiant de la page (Page ID) :</span>
                          <span style={{
                            fontSize: '14px', fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace',
                            background: 'rgba(56,189,248,0.15)', padding: '4px 12px', borderRadius: '6px',
                            border: '1px solid #38bdf8'
                          }}>
                            10987654321
                          </span>
                        </div>
                      </div>

                      {/* Curseur animé sur le Page ID */}
                      <AnimatedCursor x="70%" y="115px" label="6. Copier le Page ID dans PagePilot" color="#38bdf8" />
                    </div>
                  </BrowserFrame>
                )}
              </div>

              {/* Colonne Droite : Explications Détaillées & Actions */}
              <div style={{
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '16px', padding: '24px',
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                    <span style={{
                      width: '28px', height: '28px', borderRadius: '50%',
                      background: '#38bdf8', color: '#070a12', fontWeight: 800,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px'
                    }}>
                      {metaStep}
                    </span>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#f8fafc' }}>
                      {metaStep === 1 && "1. Accéder à Meta for Developers"}
                      {metaStep === 2 && "2. Créer une Application Type 'Entreprise'"}
                      {metaStep === 3 && "3. Ouvrir l'Explorateur Graph API"}
                      {metaStep === 4 && "4. Sélectionner la Page & les Permissions"}
                      {metaStep === 5 && "5. Générer le Jeton de Page (EAA...)"}
                      {metaStep === 6 && "6. Récupérer l'ID de votre Page"}
                    </h3>
                  </div>

                  <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: 1.6, margin: '0 0 16px' }}>
                    {metaStep === 1 && "Connectez-vous sur developers.facebook.com avec le compte Facebook propriétaire ou administrateur de votre Page Facebook, puis cliquez sur 'Mes applications' en haut à droite."}
                    {metaStep === 2 && "Créez une nouvelle application et choisissez impérativement le type 'Entreprise' (Business). Ce type débloque les permissions de gestion des Pages et de messagerie automatique Messenger."}
                    {metaStep === 3 && "Dans la barre supérieure, ouvrez le menu 'Outils' puis cliquez sur 'Explorateur Graph API'. Cet outil officiel permet de générer des jetons d'accès autorisés pour vos pages."}
                    {metaStep === 4 && "Dans le panneau de droite de l'Explorateur Graph API, ouvrez le menu 'Utilisateur ou Page' et sélectionnez obligatoirement votre Page Facebook (et non votre profil personnel). Ajoutez les 4 permissions listées ci-dessous."}
                    {metaStep === 5 && "Cliquez sur le bouton bleu 'Générer un jeton d'accès' (Generate Access Token) et acceptez la demande d'autorisation Facebook. Le jeton commence par 'EAA...'."}
                    {metaStep === 6 && "Rendez-vous sur votre Page Facebook > Onglet À Propos > Transparence de la page (ou dans l'URL de votre page) pour copier votre identifiant numérique de Page."}
                  </p>

                  {/* Boutons de copie rapide pour l'étape 4 */}
                  {metaStep === 4 && (
                    <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#cbd5e1' }}>
                        Cliquez pour copier les permissions requises :
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        {['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_messaging'].map((p) => (
                          <button
                            key={p}
                            onClick={() => copyToClipboard(p, p)}
                            style={{
                              padding: '6px 10px', borderRadius: '6px',
                              background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.25)',
                              color: '#7dd3fc', fontSize: '11px', fontFamily: 'monospace', cursor: 'pointer',
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                            }}
                          >
                            <span>{p}</span>
                            {copiedKey === p ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Conseil / Alert */}
                  <div style={{
                    marginTop: '16px', padding: '12px 14px', borderRadius: '10px',
                    background: 'rgba(56,189,248,0.06)', border: '1px solid rgba(56,189,248,0.2)',
                    display: 'flex', gap: '10px', alignItems: 'flex-start'
                  }}>
                    <Info size={16} color="#38bdf8" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
                      <strong>Astuce Pro :</strong> Une fois le jeton généré, vous pouvez le prolonger en jeton de 60 jours via le <a href="https://developers.facebook.com/tools/debug/accesstoken" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>Débogueur de jeton d'accès</a>.
                    </div>
                  </div>
                </div>

                {/* Boutons Suivant / Précédent */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <button
                    onClick={() => { setMetaStep((p) => Math.max(1, p - 1)); setIsAutoPlaying(false); }}
                    disabled={metaStep === 1}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '8px 16px', borderRadius: '8px',
                      background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                      color: metaStep === 1 ? '#64748b' : '#cbd5e1',
                      fontSize: '12px', fontWeight: 600, cursor: metaStep === 1 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <ChevronLeft size={16} /> Étape précédente
                  </button>

                  <a
                    href="https://developers.facebook.com/tools/explorer/"
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      color: '#38bdf8', fontSize: '12px', fontWeight: 600, textDecoration: 'none'
                    }}
                  >
                    Ouvrir Meta Dev <ExternalLink size={13} />
                  </a>

                  <button
                    onClick={() => { setMetaStep((p) => Math.min(6, p + 1)); setIsAutoPlaying(false); }}
                    disabled={metaStep === 6}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '8px 16px', borderRadius: '8px',
                      background: metaStep === 6 ? 'rgba(255,255,255,0.06)' : 'linear-gradient(135deg, #38bdf8, #2563eb)',
                      border: 'none', color: metaStep === 6 ? '#64748b' : '#ffffff',
                      fontSize: '12px', fontWeight: 700, cursor: metaStep === 6 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Étape suivante <ChevronRight size={16} />
                  </button>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* -------------------------------------------------------------------
            ONGLET 2 : GUIDE GOOGLE GEMINI (3 ÉTAPES VISUELLES & CURSEUR ANIMÉ)
            ------------------------------------------------------------------- */}
        {activeTab === 'gemini-guide' && (
          <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Stepper Timeline pour Gemini */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'flex-start',
              background: 'rgba(255,255,255,0.02)', padding: '12px 18px', borderRadius: '14px',
              border: '1px solid rgba(255,255,255,0.06)', overflowX: 'auto', gap: '14px'
            }}>
              {geminiStepsList.map((st) => {
                const isActive = geminiStep === st.num;
                const isPassed = geminiStep > st.num;
                return (
                  <button
                    key={st.num}
                    onClick={() => { setGeminiStep(st.num); setIsAutoPlaying(false); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      background: isActive ? 'rgba(129,140,248,0.15)' : 'transparent',
                      border: isActive ? '1px solid rgba(129,140,248,0.4)' : '1px solid transparent',
                      padding: '8px 16px', borderRadius: '10px',
                      color: isActive ? '#a5b4fc' : (isPassed ? '#34d399' : '#94a3b8'),
                      fontSize: '12px', fontWeight: 600, cursor: 'pointer'
                    }}
                  >
                    <span style={{
                      width: '22px', height: '22px', borderRadius: '50%',
                      background: isActive ? '#818cf8' : (isPassed ? '#10b981' : 'rgba(255,255,255,0.1)'),
                      color: isActive || isPassed ? '#070a12' : '#cbd5e1',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '11px', fontWeight: 800
                    }}>
                      {isPassed ? '✓' : st.num}
                    </span>
                    {st.title}
                  </button>
                );
              })}
            </div>

            {/* Zone Principale : Simulateur Visuel Gemini avec Curseur Animé */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '24px', alignItems: 'stretch' }}>
              
              {/* Colonne Gauche : Mockup Interactif Google AI Studio */}
              <div>
                {/* Étape 1 : Connexion Google AI Studio */}
                {geminiStep === 1 && (
                  <BrowserFrame url="https://aistudio.google.com">
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '18px', justifyContent: 'center', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Sparkles size={28} color="#818cf8" />
                        <span style={{ fontSize: '20px', fontWeight: 800, color: '#f8fafc' }}>Google AI Studio</span>
                      </div>
                      <div style={{ fontSize: '13px', color: '#94a3b8', textAlign: 'center', maxWidth: '380px' }}>
                        Plateforme officielle Google pour prototyper et obtenir vos clés d'API Gemini gratuitement.
                      </div>

                      {/* Bouton de connexion Google */}
                      <div style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        padding: '10px 22px', borderRadius: '8px',
                        background: '#ffffff', color: '#0f172a', fontSize: '13px', fontWeight: 700,
                        animation: 'buttonPulseHighlight 2.4s infinite ease-in-out'
                      }}>
                        <Globe size={16} color="#2563eb" />
                        Connexion avec votre compte Google
                      </div>

                      {/* Curseur animé sur le bouton de connexion */}
                      <AnimatedCursor x="50%" y="150px" label="1. Se connecter avec Google" color="#818cf8" />
                    </div>
                  </BrowserFrame>
                )}

                {/* Étape 2 : Menu Get API key */}
                {geminiStep === 2 && (
                  <BrowserFrame url="https://aistudio.google.com/app/apikey">
                    <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: '14px', height: '100%' }}>
                      {/* Sidebar gauche AI Studio */}
                      <div style={{
                        background: 'rgba(255,255,255,0.02)', borderRadius: '8px',
                        padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px'
                      }}>
                        <div style={{ fontSize: '11px', color: '#64748b', padding: '4px' }}>NAVIGATION</div>
                        <div style={{ padding: '6px 10px', fontSize: '12px', color: '#94a3b8' }}>Prompts</div>
                        
                        {/* Cible : Get API key */}
                        <div style={{
                          padding: '8px 10px', borderRadius: '6px',
                          background: 'rgba(129,140,248,0.2)', color: '#ffffff',
                          fontSize: '12px', fontWeight: 700, border: '1.5px solid #818cf8',
                          animation: 'targetGlowPulse 2.4s infinite ease-in-out',
                          display: 'flex', alignItems: 'center', gap: '6px'
                        }}>
                          <KeyRound size={13} color="#a5b4fc" />
                          Get API key
                        </div>

                        <div style={{ padding: '6px 10px', fontSize: '12px', color: '#94a3b8' }}>Tuning</div>
                      </div>

                      {/* Contenu principal */}
                      <div style={{
                        background: '#0f172a', borderRadius: '8px', padding: '16px',
                        border: '1px solid rgba(255,255,255,0.08)'
                      }}>
                        <div style={{ fontSize: '15px', fontWeight: 700, color: '#f8fafc', marginBottom: '8px' }}>
                          Clés d'API Gemini
                        </div>
                        <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                          Générez des clés d'accès compatibles avec les modèles Gemini 1.5 Flash et Gemini 2.0.
                        </div>
                      </div>

                      {/* Curseur animé sur le bouton Get API key */}
                      <AnimatedCursor x="75px" y="70px" label="2. Cliquer sur Get API key" color="#818cf8" />
                    </div>
                  </BrowserFrame>
                )}

                {/* Étape 3 : Créer et copier la clé */}
                {geminiStep === 3 && (
                  <BrowserFrame url="https://aistudio.google.com/app/apikey">
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '18px', justifyContent: 'center' }}>
                      <div style={{ textAlign: 'center' }}>
                        {/* Bouton Créer une clé */}
                        <div style={{
                          display: 'inline-flex', alignItems: 'center', gap: '8px',
                          padding: '10px 22px', borderRadius: '8px',
                          background: '#818cf8', color: '#070a12', fontSize: '13px', fontWeight: 800,
                          animation: 'buttonPulseHighlight 2.4s infinite ease-in-out'
                        }}>
                          + Create API key in new project
                        </div>
                      </div>

                      {/* Boîte clé générée avec bouton Copier */}
                      <div style={{
                        background: '#0f172a', borderRadius: '10px', padding: '14px',
                        border: '1.5px solid #818cf8', display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                      }}>
                        <div>
                          <div style={{ fontSize: '11px', color: '#a5b4fc', fontWeight: 700, marginBottom: '2px' }}>
                            ✓ CLÉ GOOGLE GEMINI :
                          </div>
                          <div style={{ fontSize: '13px', color: '#f8fafc', fontFamily: 'monospace' }}>
                            AIzaSyB3vX99...Z019Q
                          </div>
                        </div>
                        <span style={{
                          fontSize: '11px', background: '#818cf8', color: '#070a12',
                          padding: '5px 12px', borderRadius: '6px', fontWeight: 800
                        }}>
                          Copy Key
                        </span>
                      </div>

                      {/* Curseur animé sur la clé copiée */}
                      <AnimatedCursor x="75%" y="125px" label="3. Copier et coller dans PagePilot" color="#818cf8" />
                    </div>
                  </BrowserFrame>
                )}
              </div>

              {/* Colonne Droite : Explications Gemini */}
              <div style={{
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '16px', padding: '24px',
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                    <span style={{
                      width: '28px', height: '28px', borderRadius: '50%',
                      background: '#818cf8', color: '#070a12', fontWeight: 800,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px'
                    }}>
                      {geminiStep}
                    </span>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#f8fafc' }}>
                      {geminiStep === 1 && "1. Rendez-vous sur Google AI Studio"}
                      {geminiStep === 2 && "2. Accédez à l'onglet 'Get API key'"}
                      {geminiStep === 3 && "3. Créez et copiez votre clé d'API"}
                    </h3>
                  </div>

                  <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: 1.6, margin: '0 0 16px' }}>
                    {geminiStep === 1 && "Google met à disposition son infrastructure d'intelligence artificielle gratuitement sur aistudio.google.com. Connectez-vous avec n'importe quel compte Google."}
                    {geminiStep === 2 && "Dans le menu latéral de gauche, cliquez sur 'Get API key'. Aucun moyen de paiement ni carte bancaire n'est requis pour profiter du quota gratuit."}
                    {geminiStep === 3 && "Cliquez sur 'Create API key in new project', puis copiez la chaîne commençant par 'AIzaSy...'. Collez-la dans le formulaire 'Clé 1' ci-dessus pour activer Gemini Flash !"}
                  </p>

                  <div style={{
                    marginTop: '16px', padding: '12px 14px', borderRadius: '10px',
                    background: 'rgba(129,140,248,0.08)', border: '1px solid rgba(129,140,248,0.2)',
                    display: 'flex', gap: '10px', alignItems: 'flex-start'
                  }}>
                    <Sparkles size={16} color="#a5b4fc" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
                      <strong>Avantage Gemini :</strong> Le modèle <code>gemini-1.5-flash</code> offre 15 requêtes par minute (RPM) et 1 million de tokens de contexte gratuitement.
                    </div>
                  </div>
                </div>

                {/* Boutons Suivant / Précédent Gemini */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <button
                    onClick={() => { setGeminiStep((p) => Math.max(1, p - 1)); setIsAutoPlaying(false); }}
                    disabled={geminiStep === 1}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '8px 16px', borderRadius: '8px',
                      background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                      color: geminiStep === 1 ? '#64748b' : '#cbd5e1',
                      fontSize: '12px', fontWeight: 600, cursor: geminiStep === 1 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <ChevronLeft size={16} /> Étape précédente
                  </button>

                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      color: '#a5b4fc', fontSize: '12px', fontWeight: 600, textDecoration: 'none'
                    }}
                  >
                    Ouvrir AI Studio <ExternalLink size={13} />
                  </a>

                  <button
                    onClick={() => { setGeminiStep((p) => Math.min(3, p + 1)); setIsAutoPlaying(false); }}
                    disabled={geminiStep === 3}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '8px 16px', borderRadius: '8px',
                      background: geminiStep === 3 ? 'rgba(255,255,255,0.06)' : 'linear-gradient(135deg, #818cf8, #6366f1)',
                      border: 'none', color: geminiStep === 3 ? '#64748b' : '#ffffff',
                      fontSize: '12px', fontWeight: 700, cursor: geminiStep === 3 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Étape suivante <ChevronRight size={16} />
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
