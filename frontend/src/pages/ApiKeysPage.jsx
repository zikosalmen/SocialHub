import { useState, useEffect } from 'react';
import { keysApi } from '../api/keysApi';
import {
  KeyRound, Sparkles, Eye, EyeOff, CheckCircle2,
  AlertCircle, ExternalLink, HelpCircle, Save, Play, ShieldCheck,
  ChevronDown, ChevronUp, Copy, Check, Info, Cpu, Layers
} from 'lucide-react';

const FacebookIcon = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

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

  // Guide accordion / tabs
  const [activeTab, setActiveTab] = useState('meta-guide'); // 'meta-guide' or 'gemini-guide'
  const [copiedKey, setCopiedKey] = useState(null);

  useEffect(() => {
    loadConfig();
  }, []);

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

  return (
    <div style={{ maxWidth: '1160px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      
      {/* Header */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                padding: '10px', borderRadius: '12px',
                background: 'linear-gradient(135deg, rgba(56,189,248,0.2), rgba(129,140,248,0.2))',
                border: '1px solid rgba(56,189,248,0.3)'
              }}>
                <KeyRound size={24} color="#38bdf8" />
              </div>
              <div>
                <h1 style={{ fontSize: '24px', fontWeight: 700, color: '#f8fafc', margin: 0 }}>
                  Configuration des Clés API & Intégrations
                </h1>
                <p style={{ color: '#94a3b8', fontSize: '13px', margin: '4px 0 0' }}>
                  Connectez l'intelligence artificielle (Google Gemini) et votre page Facebook (Meta Graph API).
                </p>
              </div>
            </div>
          </div>

          {/* Status Badges */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '6px 14px', borderRadius: '20px',
              background: config.aiKeyConfigured ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
              border: config.aiKeyConfigured ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(245,158,11,0.3)',
              color: config.aiKeyConfigured ? '#34d399' : '#fbbf24',
              fontSize: '12px', fontWeight: 600
            }}>
              <Sparkles size={14} />
              IA : {config.aiKeyConfigured ? `${config.aiProvider.toUpperCase()} (${config.aiKeyMasked})` : 'Mode Démo interne'}
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '6px 14px', borderRadius: '20px',
              background: config.metaTokenConfigured ? 'rgba(56,189,248,0.1)' : 'rgba(148,163,184,0.1)',
              border: config.metaTokenConfigured ? '1px solid rgba(56,189,248,0.3)' : '1px solid rgba(148,163,184,0.3)',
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

      {/* Main 2-Column Grid for Forms */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(500px, 1fr))', gap: '24px' }}>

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
                  Clé 1 : Intelligence Artificielle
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
                    onClick={() => setActiveTab('gemini-guide')}
                    style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <HelpCircle size={13} /> Où trouver ma clé ?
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
                  onClick={() => setActiveTab('meta-guide')}
                  style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <HelpCircle size={13} /> Guide pas-à-pas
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

      {/* ----------------- SECTION 3 : GUIDE EXPLICATIF COMPLET SUR LE SITE ----------------- */}
      <div style={{
        background: 'rgba(255, 255, 255, 0.02)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '16px', overflow: 'hidden'
      }}>
        {/* Guide Navigation Tabs */}
        <div style={{
          display: 'flex', alignItems: 'center', borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          background: 'rgba(255, 255, 255, 0.02)', padding: '4px'
        }}>
          <button
            onClick={() => setActiveTab('meta-guide')}
            style={{
              flex: 1, padding: '12px 18px', background: activeTab === 'meta-guide' ? 'rgba(56,189,248,0.15)' : 'transparent',
              border: 'none', borderRadius: '10px', color: activeTab === 'meta-guide' ? '#38bdf8' : '#94a3b8',
              fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              transition: 'all 0.15s ease'
            }}
          >
            <FacebookIcon size={16} color={activeTab === 'meta-guide' ? '#38bdf8' : '#94a3b8'} />
            Guide Pas-à-Pas : Récupérer le Jeton Meta Graph API Facebook
          </button>
          <button
            onClick={() => setActiveTab('gemini-guide')}
            style={{
              flex: 1, padding: '12px 18px', background: activeTab === 'gemini-guide' ? 'rgba(129,140,248,0.15)' : 'transparent',
              border: 'none', borderRadius: '10px', color: activeTab === 'gemini-guide' ? '#a5b4fc' : '#94a3b8',
              fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              transition: 'all 0.15s ease'
            }}
          >
            <Sparkles size={16} />
            Guide Pas-à-Pas : Récupérer la Clé Google Gemini (Gratuit)
          </button>
        </div>

        {/* Tab 1: Meta Graph API Guide */}
        {activeTab === 'meta-guide' && (
          <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#f8fafc' }}>
                  Comment générer et récupérer votre Page Access Token Facebook ?
                </h3>
                <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: '13px' }}>
                  Suivez ces 6 étapes simples sur le portail officiel Meta for Developers.
                </p>
              </div>
              <a
                href="https://developers.facebook.com/tools/explorer/"
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '8px',
                  padding: '8px 16px', borderRadius: '8px',
                  background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.3)',
                  color: '#38bdf8', fontSize: '12px', fontWeight: 600, textDecoration: 'none'
                }}
              >
                Ouvrir Meta Graph API Explorer <ExternalLink size={14} />
              </a>
            </div>

            {/* Steps Container */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Step 1 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#38bdf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  1
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Connectez-vous sur Meta for Developers
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Rendez-vous sur <a href="https://developers.facebook.com" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>developers.facebook.com</a> avec le compte Facebook administrateur de votre Page Facebook.
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#38bdf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  2
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Créer une Application Meta (Type "Autre" & "Entreprise")
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Cliquez sur <strong>"Mes applications"</strong> puis sur <strong>"Créer une application"</strong>. Sélectionnez le cas d'usage <em>"Autre"</em>, puis le type <em>"Entreprise"</em> (Business). Donnez un nom comme <code>PagePilot-Bot</code>.
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#38bdf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  3
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Accéder à l'outil Graph API Explorer
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Dans le menu en haut, rendez-vous dans <strong>Outils</strong> &gt; <strong>Explorateur Graph API</strong>. Dans la colonne de droite, sélectionnez votre application Meta nouvellement créée.
                  </div>
                </div>
              </div>

              {/* Step 4 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#38bdf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  4
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Ajouter les 4 Permissions Nécessaires
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Dans la section <strong>"Autorisations" (Permissions)</strong> de droite, ajoutez les permissions suivantes en cliquant sur "Add a permission" :
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                    {['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_messaging'].map((perm) => (
                      <span
                        key={perm}
                        onClick={() => copyToClipboard(perm, perm)}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.25)',
                          color: '#7dd3fc', padding: '4px 10px', borderRadius: '6px',
                          fontSize: '12px', fontFamily: 'monospace', cursor: 'pointer'
                        }}
                      >
                        {perm} {copiedKey === perm ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Step 5 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#38bdf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  5
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Générer et Copier le Jeton de Page (Page Access Token)
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Dans la liste déroulante <strong>"Utilisateur ou Page"</strong>, sélectionnez <strong>votre Page Facebook</strong> (et non votre profil personnel). Cliquez ensuite sur le bouton bleu <strong>"Générer un jeton d'accès"</strong>. Le jeton généré commence par <code>EAA...</code>. Copiez-le et collez-le dans le champ ci-dessus.
                  </div>
                </div>
              </div>

              {/* Step 6 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#818cf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  6
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Trouver l'ID de votre Page Facebook
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Ouvrez votre Page sur Facebook dans un nouvel onglet, allez dans <strong>Paramètres</strong> &gt; <strong>À propos</strong> (ou regardez l'URL dans la barre d'adresse : <code>facebook.com/profile.php?id=1000...</code>). Ce numéro correspond à votre <strong>Page ID</strong>.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Google Gemini Guide */}
        {activeTab === 'gemini-guide' && (
          <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#f8fafc' }}>
                  Comment obtenir une Clé API Google Gemini gratuitement ?
                </h3>
                <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: '13px' }}>
                  Google offre un accès gratuit à l'API Gemini 1.5 Flash via Google AI Studio.
                </p>
              </div>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '8px',
                  padding: '8px 16px', borderRadius: '8px',
                  background: 'rgba(129,140,248,0.1)', border: '1px solid rgba(129,140,248,0.3)',
                  color: '#a5b4fc', fontSize: '12px', fontWeight: 600, textDecoration: 'none'
                }}
              >
                Ouvrir Google AI Studio <ExternalLink size={14} />
              </a>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Step 1 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#818cf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  1
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Accéder à Google AI Studio
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Rendez-vous sur <a href="https://aistudio.google.com" target="_blank" rel="noreferrer" style={{ color: '#a5b4fc' }}>aistudio.google.com</a> et connectez-vous avec votre compte Google standard.
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#818cf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  2
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Cliquer sur "Get API key" & Créer une clé
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Dans la barre latérale gauche, cliquez sur <strong>"Get API key"</strong>, puis cliquez sur le bouton bleu <strong>"Create API key"</strong>. Sélectionnez un projet Google Cloud ou créez-en un nouveau automatiquement en 1 clic.
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '12px', padding: '16px 20px', display: 'flex', gap: '16px', alignItems: 'flex-start'
              }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', background: '#818cf8', color: '#070a12',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '14px', flexShrink: 0
                }}>
                  3
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                    Copier la clé dans PagePilot
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '13px', marginTop: '4px', lineHeight: 1.5 }}>
                    Copiez la chaîne de caractères (commençant par <code>AIzaSy...</code>) et collez-la dans le champ <strong>"Clé 1 : Intelligence Artificielle"</strong> ci-dessus. Cliquez sur <strong>"Tester l'API IA"</strong> pour vérifier la connexion, puis sur <strong>"Enregistrer"</strong> !
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>

    </div>
  );
}
