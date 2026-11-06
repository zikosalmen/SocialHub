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

const FacebookIcon = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

// -------------------------------------------------------------
// COMPOSANT CURSEUR SOURIS ANIMÉ (ANIMATED MOUSE CURSOR)
// -------------------------------------------------------------
function AnimatedCursor({ x = '50%', y = '50%', label = 'Cliquer ici', color = '#38bdf8' }) {
  return (
    <div style={{
      position: 'absolute',
      left: x,
      top: y,
      pointerEvents: 'none',
      zIndex: 50,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      animation: 'cursorClickAnim 2.4s infinite ease-in-out',
      transition: 'left 0.4s cubic-bezier(0.4, 0, 0.2, 1), top 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
    }}>
      <div style={{ position: 'relative' }}>
        {/* Curseur souris SVG haute précision avec ombre portée */}
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" style={{ filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.85))' }}>
          <path
            d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87a.5.5 0 0 0 .35-.85L6.35 2.85a.5.5 0 0 0-.85.36z"
            fill={color}
            stroke="#ffffff"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
        {/* Onde de clic animée (Ripple effect) */}
        <span className="cursor-ripple" style={{ borderColor: color }} />
      </div>

      {label && (
        <div style={{
          marginTop: '3px', marginLeft: '16px',
          background: 'rgba(15, 23, 42, 0.95)',
          border: `1.5px solid ${color}`,
          borderRadius: '8px',
          padding: '5px 12px',
          color: '#ffffff',
          fontSize: '11px',
          fontWeight: 700,
          boxShadow: '0 8px 24px rgba(0,0,0,0.7)',
          whiteSpace: 'nowrap',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          letterSpacing: '0.2px',
          backdropFilter: 'blur(8px)'
        }}>
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: color, display: 'inline-block' }} />
          {label}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// COMPOSANT CADRE DE CAPTURE RÉELLE (REAL SCREENSHOT VIEWER)
// -------------------------------------------------------------
function RealScreenshotViewer({ imageSrc, alt, url, cursorX, cursorY, cursorLabel, cursorColor = '#38bdf8' }) {
  const [isZoomed, setIsZoomed] = useState(false);

  return (
    <div style={{
      borderRadius: '14px',
      overflow: 'hidden',
      background: '#090d16',
      border: '1px solid rgba(255, 255, 255, 0.14)',
      boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
      position: 'relative',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Barre d'en-tête du navigateur */}
      <div style={{
        background: '#111827',
        padding: '9px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
      }}>
        {/* Boutons fenêtre */}
        <div style={{ display: 'flex', gap: '6px' }}>
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }} />
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
        </div>

        {/* Barre d'URL officielle */}
        <div style={{
          flex: 1,
          maxWidth: '460px',
          margin: '0 auto',
          background: 'rgba(255, 255, 255, 0.05)',
          borderRadius: '6px',
          padding: '3px 12px',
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

        {/* Badge Capture Réelle */}
        <div style={{
          fontSize: '10px', fontWeight: 700, color: '#38bdf8',
          background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
          padding: '2px 8px', borderRadius: '12px'
        }}>
          Capture Réelle
        </div>
      </div>

      {/* Conteneur de l'image réelle avec Curseur Animé par-dessus */}
      <div style={{
        position: 'relative',
        width: '100%',
        height: '360px',
        background: '#070a12',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <img
          src={imageSrc}
          alt={alt}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            objectPosition: 'top center',
            display: 'block'
          }}
        />

        {/* Curseur Animé positionné précisément sur l'action de l'image */}
        <AnimatedCursor x={cursorX} y={cursorY} label={cursorLabel} color={cursorColor} />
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
            ONGLET 1 : GUIDE META GRAPH API (6 ÉTAPES AVEC VRAIES IMAGES & CURSEUR ANIMÉ)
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

            {/* Zone Principale : Vraie Image avec Curseur Animé */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '24px', alignItems: 'stretch' }}>
              
              {/* Colonne Gauche : Vraie Capture d'Écran avec Curseur Animé */}
              <div>
                {metaStep === 1 && (
                  <RealScreenshotViewer
                    imageSrc={metaStep1Img}
                    alt="Capture d'écran réelle Meta for Developers"
                    url="https://developers.facebook.com"
                    cursorX="90%"
                    cursorY="12px"
                    cursorLabel="1. Se connecter et ouvrir Mes Apps"
                    cursorColor="#38bdf8"
                  />
                )}

                {metaStep === 2 && (
                  <RealScreenshotViewer
                    imageSrc={metaStep2Img}
                    alt="Capture d'écran réelle Assistant Créer une app Meta"
                    url="https://developers.facebook.com/apps/create"
                    cursorX="48%"
                    cursorY="45%"
                    cursorLabel="2. Sélectionner le type 'Business' (Entreprise)"
                    cursorColor="#38bdf8"
                  />
                )}

                {metaStep === 3 && (
                  <RealScreenshotViewer
                    imageSrc={metaStep3Img}
                    alt="Capture d'écran réelle Menu Outils Meta"
                    url="https://developers.facebook.com/tools/explorer"
                    cursorX="54%"
                    cursorY="14px"
                    cursorLabel="3. Ouvrir Outils > Explorateur Graph API"
                    cursorColor="#38bdf8"
                  />
                )}

                {metaStep === 4 && (
                  <RealScreenshotViewer
                    imageSrc={metaStep4Img}
                    alt="Capture d'écran réelle Graph API Explorer Page et Permissions"
                    url="https://developers.facebook.com/tools/explorer"
                    cursorX="80%"
                    cursorY="46%"
                    cursorLabel="4. Choisir la Page Facebook & 4 Permissions"
                    cursorColor="#38bdf8"
                  />
                )}

                {metaStep === 5 && (
                  <RealScreenshotViewer
                    imageSrc={metaStep5Img}
                    alt="Capture d'écran réelle Générer le Jeton de Page"
                    url="https://developers.facebook.com/tools/explorer"
                    cursorX="80%"
                    cursorY="76%"
                    cursorLabel="5. Clic sur 'Generate Access Token'"
                    cursorColor="#38bdf8"
                  />
                )}

                {metaStep === 6 && (
                  <RealScreenshotViewer
                    imageSrc={metaStep6Img}
                    alt="Capture d'écran réelle Facebook Page ID Transparence"
                    url="https://www.facebook.com/PagePilotOfficial"
                    cursorX="36%"
                    cursorY="80%"
                    cursorLabel="6. Copier l'ID numérique de votre Page"
                    cursorColor="#38bdf8"
                  />
                )}
              </div>

              {/* Colonne Droite : Explications Pédagogiques Détaillées */}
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
                      {metaStep === 1 && "1. Accéder au Portail Meta for Developers"}
                      {metaStep === 2 && "2. Créer une Application Type 'Business'"}
                      {metaStep === 3 && "3. Accéder à l'Explorateur Graph API"}
                      {metaStep === 4 && "4. Sélectionner la Page & Ajouter les Permissions"}
                      {metaStep === 5 && "5. Générer le Page Access Token (EAA...)"}
                      {metaStep === 6 && "6. Récupérer l'ID de votre Page Facebook"}
                    </h3>
                  </div>

                  <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: 1.6, margin: '0 0 16px' }}>
                    {metaStep === 1 && "Rendez-vous sur le site officiel developers.facebook.com. Connectez-vous avec le compte Facebook administrateur de votre Page Facebook commerciale, puis cliquez sur 'Mes applications' en haut à droite."}
                    {metaStep === 2 && "Créez une application et sélectionnez impérativement le type 'Business' (Entreprise). C'est le seul type autorisant la gestion des Pages Facebook, les publications automatiques et la messagerie Messenger."}
                    {metaStep === 3 && "Dans la barre de menu supérieure, cliquez sur 'Outils' (Tools) puis choisissez 'Explorateur Graph API' (Graph API Explorer). C'est l'environnement officiel Meta pour manipuler l'API."}
                    {metaStep === 4 && "Dans le volet latéral droit, sous 'User or Page', sélectionnez obligatoirement votre Page Facebook (et non votre profil personnel). Ajoutez ensuite les 4 permissions requises ci-dessous."}
                    {metaStep === 5 && "Cliquez sur le bouton bleu 'Generate Access Token'. Validez la fenêtre de confirmation Facebook. Le jeton d'accès débutant par 'EAA...' s'affiche dans la zone de texte : copiez-le !"}
                    {metaStep === 6 && "Sur Facebook, accédez à votre Page > Section 'À propos' > 'Transparence de la page' pour trouver votre numéro de Page ID (ex: 10987654321). Collez-le avec votre jeton dans le formulaire ci-dessus."}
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
                      <strong>Astuce Pro :</strong> Les jetons de test expirent en quelques heures. Prolongez votre jeton à 60 jours via le <a href="https://developers.facebook.com/tools/debug/accesstoken" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>Débogueur de jeton d'accès</a>.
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
                    Ouvrir Graph Explorer <ExternalLink size={13} />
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
            ONGLET 2 : GUIDE GOOGLE GEMINI (3 ÉTAPES AVEC VRAIES IMAGES & CURSEUR ANIMÉ)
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

            {/* Zone Principale : Vraies Images Google AI Studio avec Curseur Animé */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '24px', alignItems: 'stretch' }}>
              
              {/* Colonne Gauche : Vraies Captures d'Écran Google AI Studio */}
              <div>
                {geminiStep === 1 && (
                  <RealScreenshotViewer
                    imageSrc={geminiStep1Img}
                    alt="Capture réelle Google AI Studio Homepage"
                    url="https://aistudio.google.com"
                    cursorX="90%"
                    cursorY="12px"
                    cursorLabel="1. Se connecter avec votre compte Google"
                    cursorColor="#818cf8"
                  />
                )}

                {geminiStep === 2 && (
                  <RealScreenshotViewer
                    imageSrc={geminiStep2Img}
                    alt="Capture réelle Google AI Studio Get API key"
                    url="https://aistudio.google.com/app/apikey"
                    cursorX="110px"
                    cursorY="41%"
                    cursorLabel="2. Clic sur 'Get API key' dans le menu"
                    cursorColor="#818cf8"
                  />
                )}

                {geminiStep === 3 && (
                  <RealScreenshotViewer
                    imageSrc={geminiStep3Img}
                    alt="Capture réelle Google AI Studio Clé générée"
                    url="https://aistudio.google.com/app/apikey"
                    cursorX="34%"
                    cursorY="44%"
                    cursorLabel="3. Clic sur '+ Create API key' et Copier"
                    cursorColor="#818cf8"
                  />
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
                    {geminiStep === 2 && "Dans le menu latéral gauche, cliquez sur 'Get API key' (icône de clé). Aucun moyen de paiement ni carte bancaire n'est requis pour profiter du quota gratuit."}
                    {geminiStep === 3 && "Cliquez sur '+ Create API key', puis copiez la chaîne commençant par 'AIzaSy...'. Collez-la dans le formulaire 'Clé 1' ci-dessus pour activer Gemini Flash immédiatement !"}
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
