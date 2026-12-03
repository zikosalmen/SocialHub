import { useState, useEffect } from 'react';
import {
  Settings, Send, CheckCircle2, AlertCircle, Loader2,
  X, Bot, Zap, Clock, KeyRound, ExternalLink, Package,
  ChevronDown, ChevronUp,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';

function cleanErrorMessage(raw) {
  if (!raw) return 'Impossible de préparer la réponse pour le moment.';
  const s = String(raw).toLowerCase();
  if (s.includes('invalid api key') || s.includes('401') || s.includes('non valide') || s.includes('non reconnue')) {
    return 'Votre clé d’accès est incorrecte ou a expiré. Veuillez vérifier votre clé ou en saisir une nouvelle ci-dessous.';
  }
  if (s.includes('quota') || s.includes('rate limit') || s.includes('429')) {
    return 'La limite d’utilisation de ce service a été atteinte. Veuillez patienter un instant ou changer de service.';
  }
  if (s.includes('aucune clé') || s.includes('manquante')) {
    return 'Aucune clé d’accès n’est encore configurée. Renseignez votre clé ci-dessous ou dans la page Connexions.';
  }
  return String(raw);
}

function cleanProviderLabel(provider) {
  if (provider === 'groq') return 'Groq';
  if (provider === 'gemini') return 'Google Gemini';
  if (provider === 'openai') return 'ChatGPT';
  if (provider === 'demo') return 'Mode Démo';
  return provider || 'Assistant';
}

export default function AiPromptTestModal({
  isOpen,
  onClose,
  pageName,
  pageId,
  type = 'messages', // 'messages' | 'comments' | 'autoposts'
  initialPrompt = '',
  onSavePrompt,
  onTestPrompt,
}) {
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState(initialPrompt);
  const [testInput, setTestInput] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState(null);

  // Saved key status
  const [savedKeyInfo, setSavedKeyInfo] = useState(null); // { provider, configured, masked }

  // Direct key entry if needed
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [overrideProvider, setOverrideProvider] = useState('groq');
  const [overrideKey, setOverrideKey] = useState('');
  const [overrideModel, setOverrideModel] = useState('allam-2-7b');

  // Load saved key info on open
  useEffect(() => {
    if (isOpen) {
      api.get('/config/keys').then(res => {
        const d = res.data;
        const provider = d.aiProvider || 'groq';
        const configured = provider === 'groq' ? d.groqKeyConfigured : d.geminiKeyConfigured;
        const masked = provider === 'groq' ? d.groqApiKeyMasked : d.geminiApiKeyMasked;
        setSavedKeyInfo({ provider, configured: !!configured, masked: masked || '' });
        setOverrideProvider(provider);
        setOverrideModel(d.aiModel || (provider === 'gemini' ? 'gemini-1.5-flash' : 'allam-2-7b'));
      }).catch(() => setSavedKeyInfo(null));
    }
  }, [isOpen]);

  const isOpportunities = /فرص|عمل|دراسة|منح|تأشير|هجرة|إخبار|journal|emploi|opportunit|bourse|étude|etude|visa/i
    .test(`${pageName || ''} ${prompt || ''} ${initialPrompt || ''}`);

  useEffect(() => {
    setPrompt(initialPrompt || '');
  }, [initialPrompt]);

  useEffect(() => {
    if (isOpen) {
      setTestResult(null);
      setError(null);
      setSaveSuccess(false);
      if (isOpportunities) {
        if (type === 'messages') {
          setTestInput('السلام عليكم، ما هي فرص العمل والدراسة المتاحة حالياً؟');
        } else if (type === 'comments') {
          setTestInput('هل توجد عقود عمل في ألمانيا أو منح دراسية؟');
        } else {
          setTestInput('أحدث فرص العمل في ألمانيا وكندا والمنح الدراسية');
        }
      } else {
        if (type === 'messages') {
          setTestInput('Bonjour ! Quels sont vos articles ou services disponibles ?');
        } else if (type === 'comments') {
          setTestInput('Superbe publication ! Pouvez-vous me donner plus de détails ?');
        } else {
          setTestInput('Mise en avant de nos nouveautés du jour');
        }
      }
    }
  }, [isOpen, type, isOpportunities]);
  if (!isOpen) return null;

  const title = type === 'messages'
    ? 'Configuration — Réponses aux messages'
    : type === 'comments'
      ? 'Configuration — Réponses aux commentaires'
      : 'Configuration — Publications automatiques';

  const promptPlaceholder = type === 'messages'
    ? 'Ex: Réponds chaleureusement et avec politesse. Renseigne les clients sur nos produits, nos prix et invite-les à commander en boutique...'
    : type === 'comments'
      ? 'Ex: Réponds aux commentaires de façon courte (1 à 2 phrases), dynamique et bienveillante en invitant à nous contacter en message privé...'
      : 'Ex: Rédige des publications chaleureuses et vendeuses avec des émojis pertinents et les informations de nos produits...';

  const testLabel = type === 'messages'
    ? 'Écrivez un message client de test...'
    : type === 'comments'
      ? 'Écrivez un commentaire de test...'
      : 'Indiquez un thème ou sujet de publication...';

  const quickExamples = isOpportunities
    ? (type === 'messages' ? [
      'السلام عليكم، ما هي فرص العمل في ألمانيا؟',
      'هل توجد تأشيرات أو منح للدراسة في كندا وفرنسا؟',
      'أبحث عن عقود تمريض أو عمل موسمي في إيطاليا',
    ] : type === 'comments' ? [
      'كيف يمكن التقديم على بطاقة الفرص الألمانية؟',
      'هل التقديم مجاني وما هي الشروط؟',
      'أريد تفاصيل أكثر عن منح فرنسا من فضلكم',
    ] : [
      'فرص العمل الجديدة في ألمانيا 2026',
      'منح الدراسة في فرنسا وكندا',
      'عقود العمل الموسمية في إيطاليا',
    ])
    : (type === 'messages' ? [
      'Bonjour, quels sont vos services ou articles disponibles ?',
      'Pouvez-vous me donner plus d’informations et vos tarifs ?',
      'Comment puis-je passer commande ou vous contacter ?',
    ] : type === 'comments' ? [
      'Quel est le tarif s’il vous plaît ?',
      'Est-ce encore disponible aujourd’hui ?',
      'Pouvez-vous me contacter en message privé ?',
    ] : [
      'Présentation de nos nouveautés de la semaine',
      'Offre spéciale pour nos abonnés',
      'Conseils et informations utiles du jour',
    ]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (onSavePrompt) {
        await onSavePrompt(prompt);
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch {
      setError('Impossible d’enregistrer vos consignes.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testInput.trim() || testing) return;
    setTesting(true);
    setError(null);
    setTestResult(null);

    const testOptions = {};
    if (overrideKey.trim()) {
      testOptions.apiKey = overrideKey.trim();
      testOptions.provider = overrideProvider;
      testOptions.model = overrideModel;
    }

    try {
      const res = await onTestPrompt(testInput.trim(), prompt, testOptions);
      if (res.success === false || res.error) {
        setError(cleanErrorMessage(res.error || res.message));
      } else {
        setTestResult(res);
      }
    } catch (e) {
      const raw = e.response?.data?.error || e.response?.data?.message || e.message;
      setError(cleanErrorMessage(raw));
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 700,
          background: 'var(--surface, #16181d)',
          border: '1px solid var(--card-border, rgba(255,255,255,0.1))',
          borderRadius: 20,
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--card-border, rgba(255,255,255,0.08))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--card-bg, #1a1d24)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #0a84ff 0%, #0060df 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(10,132,255,0.35)',
            }}>
              <Settings size={20} color="#fff" />
            </div>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary, #fff)' }}>
                {title}
              </h2>
              <p style={{ fontSize: 12, margin: '2px 0 0', color: 'var(--text-secondary, #9ca3af)' }}>
                Personnalisez la façon dont votre assistant répond à vos clients
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary, #9ca3af)',
              cursor: 'pointer',
              padding: 6,
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body (scrollable) */}
        <div style={{
          padding: '20px 24px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          background: 'var(--surface, #16181d)',
        }}>
          {/* Instructions section */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <label style={{ fontSize: 13, fontWeight: 650, color: 'var(--text-primary, #fff)' }}>
                Instructions pour votre assistant
              </label>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: saveSuccess ? '#10b981' : '#0a84ff',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 650,
                  cursor: saving ? 'default' : 'pointer',
                  transition: 'background 0.2s',
                }}
              >
                {saving ? (
                  <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                ) : saveSuccess ? (
                  <CheckCircle2 size={13} />
                ) : (
                  <Zap size={13} />
                )}
                {saveSuccess ? 'Enregistré !' : 'Enregistrer'}
              </button>
            </div>

            <textarea
              rows={4}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder={promptPlaceholder}
              style={{
                width: '100%',
                padding: '12px 14px',
                background: 'var(--card-bg, #1e222b)',
                border: '1px solid var(--card-border, rgba(255,255,255,0.12))',
                borderRadius: 12,
                color: 'var(--text-primary, #fff)',
                fontSize: 13,
                lineHeight: 1.5,
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
            <p style={{ fontSize: 11, color: 'var(--text-secondary, #9ca3af)', marginTop: 6, marginBottom: 0 }}>
              Ces consignes indiquent à votre assistant comment répondre à vos clients, quel ton adopter et comment présenter vos produits.
            </p>
          </div>

          {/* Key accordion (Simple, non-technical) */}
          <div style={{
            background: 'var(--card-bg, #1a1d24)',
            border: `1px solid ${savedKeyInfo?.configured ? 'rgba(16,185,129,0.35)' : 'var(--card-border, rgba(255,255,255,0.08))'}`,
            borderRadius: 12,
            padding: '10px 14px',
          }}>
            <button
              type="button"
              onClick={() => setShowKeyConfig(v => !v)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-secondary, #9ca3af)',
                fontSize: 12,
                fontWeight: 600,
                padding: 0,
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <KeyRound size={14} color={savedKeyInfo?.configured ? '#10b981' : '#0a84ff'} />
                {savedKeyInfo?.configured ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ color: 'var(--text-primary, #fff)', fontWeight: 650 }}>
                      Clé {cleanProviderLabel(savedKeyInfo.provider)} active
                    </span>
                    <span style={{
                      background: 'rgba(16,185,129,0.15)',
                      color: '#34d399',
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 8px',
                      borderRadius: 10,
                      border: '1px solid rgba(16,185,129,0.3)',
                    }}>
                      Enregistrée en base de données
                    </span>
                  </span>
                ) : (
                  <span>Renseigner ou vérifier votre clé d’accès</span>
                )}
              </span>
              {showKeyConfig ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {showKeyConfig && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 10, borderTop: '1px solid var(--card-border, rgba(255,255,255,0.06))' }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    value={overrideProvider}
                    onChange={e => {
                      const p = e.target.value;
                      setOverrideProvider(p);
                      if (p === 'groq') setOverrideModel('allam-2-7b');
                      else if (p === 'gemini') setOverrideModel('gemini-1.5-flash');
                      else setOverrideModel('gpt-4o-mini');
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--surface, #16181d)',
                      border: '1px solid var(--card-border, rgba(255,255,255,0.15))',
                      color: 'var(--text-primary, #fff)',
                      fontSize: 12,
                      outline: 'none',
                    }}
                  >
                    <option value="groq">Groq (Rapide)</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">ChatGPT</option>
                  </select>

                  <input
                    type="password"
                    placeholder="Collez une nouvelle clé d'accès ici si vous souhaitez la remplacer"
                    value={overrideKey}
                    onChange={e => setOverrideKey(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--surface, #16181d)',
                      border: '1px solid var(--card-border, rgba(255,255,255,0.15))',
                      color: 'var(--text-primary, #fff)',
                      fontSize: 12,
                      outline: 'none',
                    }}
                  />
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary, #9ca3af)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>{savedKeyInfo?.configured ? 'Votre clé enregistrée est utilisée par défaut.' : 'La clé sera vérifiée et enregistrée automatiquement.'}</span>
                  <a
                    href="/keys"
                    onClick={e => { e.preventDefault(); onClose(); navigate('/keys'); }}
                    style={{ color: '#0a84ff', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 3, fontWeight: 600 }}
                  >
                    Ouvrir la page Connexions <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Live Test Sandbox Section */}
          <div style={{
            background: 'var(--card-bg, #1a1d24)',
            border: '1px solid var(--card-border, rgba(255,255,255,0.1))',
            borderRadius: 14,
            padding: 16,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span style={{ fontSize: 15 }}>🧪</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary, #fff)' }}>
                  Essayer les réponses en direct
                </span>
              </div>
              <span style={{
                fontSize: 11,
                padding: '2px 8px',
                borderRadius: 12,
                background: 'rgba(10,132,255,0.12)',
                color: '#38bdf8',
                fontWeight: 650,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}>
                <Package size={11} /> Catalogue relié
              </span>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-secondary, #9ca3af)', margin: '0 0 12px' }}>
              {isOpportunities
                ? 'Posez une question comme un abonné pour tester comment votre assistant répond avec votre base de données.'
                : 'Posez une question comme un client pour voir comment votre assistant répond avec vos données.'}
            </p>

            {/* Quick example chips */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              <span style={{ fontSize: 11, color: 'var(--text-secondary, #9ca3af)', alignSelf: 'center' }}>Exemples :</span>
              {quickExamples.map((ex, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTestInput(ex)}
                  style={{
                    background: 'var(--surface, #16181d)',
                    border: '1px solid var(--card-border, rgba(255,255,255,0.1))',
                    borderRadius: 14,
                    padding: '3px 10px',
                    fontSize: 11,
                    color: 'var(--text-secondary, #9ca3af)',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                >
                  {ex}
                </button>
              ))}
            </div>

            {/* Test input bar */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                type="text"
                value={testInput}
                onChange={e => setTestInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleTest();
                  }
                }}
                placeholder={testLabel}
                style={{
                  flex: '1 1 200px',
                  minWidth: 0,
                  padding: '11px 14px',
                  background: 'var(--surface, #16181d)',
                  border: '1px solid var(--card-border, rgba(255,255,255,0.15))',
                  borderRadius: 10,
                  color: 'var(--text-primary, #fff)',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={handleTest}
                disabled={!testInput.trim() || testing}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '11px 20px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#0a84ff',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 650,
                  cursor: !testInput.trim() || testing ? 'default' : 'pointer',
                  opacity: !testInput.trim() || testing ? 0.7 : 1,
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(10,132,255,0.3)',
                }}
              >
                {testing ? (
                  <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  <Send size={14} />
                )}
                {testing ? 'Rédaction…' : 'Tester'}
              </button>
            </div>

            {/* Error Notification */}
            {error && (
              <div style={{
                marginTop: 14,
                padding: '12px 16px',
                borderRadius: 12,
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, color: '#f87171', fontSize: 13 }}>
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <div style={{ flex: 1, lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 650, color: '#fca5a5' }}>Attention :</div>
                    <div style={{ marginTop: 2, fontSize: 12.5, color: 'var(--text-primary, #fff)' }}>{error}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 25 }}>
                  <button
                    type="button"
                    onClick={() => setShowKeyConfig(true)}
                    style={{
                      background: 'rgba(239,68,68,0.15)',
                      border: '1px solid rgba(239,68,68,0.3)',
                      color: '#fca5a5',
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    Renseigner la clé ici
                  </button>
                  <button
                    type="button"
                    onClick={() => { onClose(); navigate('/keys'); }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#0a84ff',
                      fontSize: 11,
                      cursor: 'pointer',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    Ouvrir la page Connexions <ExternalLink size={11} />
                  </button>
                </div>
              </div>
            )}

            {/* Test result bubble */}
            {testResult && (
              <div style={{
                marginTop: 14,
                padding: '16px',
                borderRadius: 14,
                background: 'rgba(10,132,255,0.06)',
                border: '1px solid rgba(10,132,255,0.25)',
              }}>
                {/* Result metadata */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Bot size={16} color="#0a84ff" />
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#0a84ff' }}>
                      Réponse de votre assistant
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary, #9ca3af)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    {testResult.provider && (
                      <span style={{
                        fontWeight: 700,
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: 'rgba(10,132,255,0.15)',
                        color: '#38bdf8',
                      }}>
                        {cleanProviderLabel(testResult.provider)}
                      </span>
                    )}
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#34d399' }}>
                      <Clock size={11} /> Réponse instantanée
                    </span>
                  </div>
                </div>

                {/* Grounded products indicator */}
                {testResult.groundedProducts && testResult.groundedProducts.length > 0 && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 10,
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: 'rgba(16,185,129,0.1)',
                    border: '1px solid rgba(16,185,129,0.25)',
                    fontSize: 11,
                    color: '#34d399',
                    flexWrap: 'wrap',
                  }}>
                    <Package size={12} style={{ flexShrink: 0 }} />
                    <span style={{ fontWeight: 600 }}>Articles du catalogue recommandés :</span>
                    {testResult.groundedProducts.map((p, idx) => (
                      <span key={idx} style={{
                        background: 'rgba(16,185,129,0.2)',
                        padding: '1px 7px',
                        borderRadius: 4,
                        fontWeight: 600,
                        color: '#fff',
                      }}>
                        {p}
                      </span>
                    ))}
                  </div>
                )}

                {/* The actual AI response */}
                <div style={{
                  fontSize: 13.5,
                  color: 'var(--text-primary, #fff)',
                  lineHeight: 1.6,
                  whiteSpace: 'pre-wrap',
                  background: 'var(--surface, #16181d)',
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid var(--card-border, rgba(255,255,255,0.06))',
                }}>
                  {testResult.reply || testResult.content}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: '14px 24px',
          borderTop: '1px solid var(--card-border, rgba(255,255,255,0.08))',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--card-bg, #1a1d24)',
        }}>
          <span style={{ fontSize: 11, color: 'var(--text-secondary, #9ca3af)' }}>
            Les réponses s’appuient sur vos consignes et votre catalogue de produits
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 20px',
              borderRadius: 10,
              background: 'var(--surface, #272a34)',
              border: '1px solid var(--card-border, rgba(255,255,255,0.1))',
              color: 'var(--text-primary, #fff)',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
