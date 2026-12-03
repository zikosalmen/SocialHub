import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Power, PowerOff, Loader2, AlertCircle, CheckCircle2, Sparkles,
  Clock, Trash2, Send, Calendar, Plus, ChevronDown, ChevronUp,
  Settings, ExternalLink,
} from 'lucide-react';
import {
  getAutopostPages, getPageSchedule, updatePageSchedule,
  getPostHistory, generatePreview, publishNow, testAutopostPrompt,
} from '../api/autopostsApi';
import AiPromptTestModal from '../components/AiPromptTestModal';

const PROVIDERS = [
  { value: 'groq', label: 'Groq (Ultra-rapide)' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openai', label: 'OpenAI GPT' },
];

const MODELS = {
  groq: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
  gemini: ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo'],
};

const LANGUAGES = [
  { value: 'fr', label: 'Français' },
  { value: 'ar', label: 'Arabe' },
  { value: 'en', label: 'Anglais' },
];

function timeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'À l’instant';
  if (diff < 3600) return `${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
  return `${Math.floor(diff / 86400)} j`;
}

function PageCard({ page, isActive, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        padding: '12px 14px',
        background: isActive ? 'rgba(10,132,255,0.12)' : 'transparent',
        border: isActive ? '1px solid rgba(10,132,255,0.35)' : '1px solid transparent',
        borderRadius: 12,
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all 0.18s ease',
        marginBottom: 6,
      }}
    >
      <div style={{
        width: 36,
        height: 36,
        borderRadius: '50%',
        background: 'linear-gradient(135deg,#1877F2,#0a84ff)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}>
        <span style={{ fontSize: 16 }}>📘</span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontWeight: 650,
          fontSize: 13,
          color: 'var(--text-primary)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {page.pageName}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
          {page.isEnabled ? (
            <span style={{ color: '#30d158' }}>● Actives · {page.postsPerDay}/jour</span>
          ) : (
            <span>Désactivées</span>
          )}
        </div>
      </div>
      <span style={{ fontSize: 11, color: 'var(--text-tertiary)', flexShrink: 0 }}>
        {page.historyCount} publiés
      </span>
    </button>
  );
}

function TimeSlot({ time, onRemove, onChange }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '5px 10px',
      background: 'var(--surface-raised)',
      borderRadius: 8,
      border: '1px solid var(--card-border)',
    }}>
      <Clock size={12} color="var(--text-tertiary)" />
      <input
        type="time"
        value={time}
        onChange={e => onChange(e.target.value)}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--text-primary)',
          fontSize: 13,
          fontWeight: 600,
          outline: 'none',
          cursor: 'pointer',
        }}
      />
      <button
        type="button"
        onClick={onRemove}
        style={{
          background: 'none',
          border: 'none',
          color: '#ff453a',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          padding: 2,
        }}
        title="Supprimer cet horaire"
      >
        <Trash2 size={12} />
      </button>
    </div>
  );
}

function HistoryCard({ item }) {
  const [expanded, setExpanded] = useState(false);
  const statusColor = item.status === 'PUBLISHED' ? '#30d158' : item.status === 'FAILED' ? '#ff453a' : '#ffd60a';
  const statusLabel = item.status === 'PUBLISHED' ? 'Publié' : item.status === 'FAILED' ? 'Échec' : 'Brouillon';

  return (
    <div style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.07)',
      borderRadius: 12,
      padding: '12px 14px',
      marginBottom: 8,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: statusColor }}>{statusLabel}</span>
          <span style={{ fontSize: 12, color: '#73747a' }}>· {timeAgo(item.created_at)}</span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          style={{ background: 'none', border: 'none', color: '#73747a', cursor: 'pointer' }}
        >
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>
      {!expanded && (
        <div style={{
          fontSize: 12,
          color: '#73747a',
          marginTop: 6,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {(item.title || item.post_content || '').slice(0, 90)}…
        </div>
      )}
      {expanded && (
        <div style={{
          marginTop: 8,
          fontSize: 13,
          color: '#c7c7cc',
          lineHeight: 1.6,
          whiteSpace: 'pre-wrap',
          background: 'rgba(255,255,255,0.03)',
          borderRadius: 8,
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}>
          {item.image_url && (
            <img
              src={item.image_url}
              alt={item.title || 'Article'}
              style={{ width: '100%', maxHeight: 150, objectFit: 'cover', borderRadius: 8 }}
              onError={e => { e.currentTarget.style.display = 'none'; }}
            />
          )}
          {item.title && <div style={{ fontWeight: 700, color: '#f5f5f7' }}>{item.title}</div>}
          <div>{item.post_content}</div>
          {item.error_message && (
            <div style={{ fontSize: 11, color: '#ff6b6b' }}>Erreur : {item.error_message}</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AutoPostsPage() {
  const [pages, setPages] = useState([]);
  const [activePage, setActivePage] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [localSchedule, setLocalSchedule] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewContent, setPreviewContent] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [previewSource, setPreviewSource] = useState(null);
  const [notification, setNotification] = useState(null);
  const [showPromptModal, setShowPromptModal] = useState(false);

  const notify = useCallback((type, text) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  const fetchPages = useCallback(() => {
    setLoading(true);
    getAutopostPages()
      .then(data => {
        setPages(data || []);
        if (data && data.length > 0) {
          setActivePage(data[0]);
        }
      })
      .catch(() => notify('error', 'Impossible de charger les pages'))
      .finally(() => setLoading(false));
  }, [notify]);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  useEffect(() => {
    if (!activePage) return;
    setScheduleLoading(true);
    getPageSchedule(activePage.externalPageId)
      .then(data => {
        setSchedule(data);
        setLocalSchedule({
          ...data,
          postTimes: [...(data.postTimes || ['08:00', '12:00', '17:00', '20:00'])],
        });
      })
      .catch(() => notify('error', 'Erreur de chargement des paramètres'))
      .finally(() => setScheduleLoading(false));

    getPostHistory(activePage.externalPageId)
      .then(setHistory)
      .catch(() => {});

    setPreviewTitle('');
    setPreviewContent('');
    setPreviewImageUrl('');
    setPreviewSource(null);
  }, [activePage, notify]);

  const handleSave = useCallback(async () => {
    if (!activePage || !localSchedule || saving) return;
    setSaving(true);
    try {
      const res = await updatePageSchedule(activePage.externalPageId, {
        isEnabled: localSchedule.isEnabled,
        postTimes: localSchedule.postTimes,
        aiPrompt: localSchedule.ai_prompt,
        aiModel: localSchedule.ai_model,
        aiProvider: localSchedule.ai_provider,
        language: localSchedule.language,
        includeProducts: localSchedule.includeProducts,
      });
      setSchedule(res.schedule);
      setLocalSchedule(prev => ({ ...prev, ...res.schedule, postTimes: res.schedule.postTimes || prev.postTimes }));
      setPages(prev => prev.map(p => p.id === activePage.id ? {
        ...p,
        isEnabled: res.schedule.isEnabled,
        postsPerDay: (res.schedule.postTimes || []).length,
      } : p));
      notify('success', 'Réglages enregistrés avec succès');
    } catch {
      notify('error', 'Impossible d’enregistrer les modifications');
    } finally {
      setSaving(false);
    }
  }, [activePage, localSchedule, saving, notify]);

  const handleGenerate = useCallback(async () => {
    if (!activePage || generating) return;
    setGenerating(true);
    setPreviewTitle('');
    setPreviewContent('');
    setPreviewImageUrl('');
    setPreviewSource(null);
    try {
      const res = await generatePreview(activePage.externalPageId, {
        customPrompt: localSchedule?.ai_prompt,
        language: localSchedule?.language,
        provider: localSchedule?.ai_provider,
        model: localSchedule?.ai_model,
      });
      setPreviewTitle(res.title || '');
      setPreviewContent(res.content || '');
      setPreviewImageUrl(res.imageUrl || '');
      setPreviewSource(res.sourceArticle || null);
      notify('success', 'Article importé de la BD et adapté avec succès');
    } catch (err) {
      notify('error', err.response?.data?.error || 'L’IA n’a pas pu générer de publication');
    } finally {
      setGenerating(false);
    }
  }, [activePage, generating, localSchedule, notify]);

  const handlePublishNow = useCallback(async () => {
    if (!activePage || publishing) return;
    setPublishing(true);
    try {
      const res = await publishNow(activePage.externalPageId, previewContent ? {
        title: previewTitle,
        content: previewContent,
        imageUrl: previewImageUrl,
      } : null);
      setHistory(prev => [res.post, ...prev]);
      if (res.ok) {
        setPreviewTitle('');
        setPreviewContent('');
        setPreviewImageUrl('');
        setPreviewSource(null);
        notify('success', 'Publication publiée sur votre Page Facebook !');
      } else {
        notify('error', res.error || 'Enregistré avec échec d’envoi Facebook');
      }
    } catch (err) {
      notify('error', err.response?.data?.error || 'Impossible de publier');
    } finally {
      setPublishing(false);
    }
  }, [activePage, publishing, previewTitle, previewContent, previewImageUrl, notify]);

  const addTimeSlot = () => {
    if (!localSchedule || localSchedule.postTimes.length >= 8) return;
    setLocalSchedule(prev => ({ ...prev, postTimes: [...prev.postTimes, '10:00'] }));
  };

  const removeTimeSlot = (i) => {
    setLocalSchedule(prev => ({
      ...prev,
      postTimes: prev.postTimes.filter((_, idx) => idx !== i),
    }));
  };

  const updateTimeSlot = (i, val) => {
    setLocalSchedule(prev => ({
      ...prev,
      postTimes: prev.postTimes.map((t, idx) => idx === i ? val : t),
    }));
  };

  const selectStyle = {
    width: '100%',
    padding: '9px 12px',
    background: 'var(--input-bg)',
    border: '1px solid var(--input-border)',
    borderRadius: 10,
    color: 'var(--text-primary)',
    fontSize: 13,
    outline: 'none',
    cursor: 'pointer',
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--text-tertiary)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    );
  }

  return (
    <div className="pp-autoposts-shell">
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>

      {/* Notifications */}
      {notification && (
        <div style={{
          position: 'fixed',
          top: 20,
          right: 20,
          zIndex: 9999,
          padding: '12px 20px',
          borderRadius: 12,
          background: notification.type === 'error' ? 'rgba(255,69,58,0.95)' : 'var(--surface-raised)',
          border: `1px solid ${notification.type === 'error' ? '#ff6b6b' : '#30d158'}`,
          color: 'var(--text-primary)',
          fontSize: 13,
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          backdropFilter: 'blur(12px)',
          boxShadow: 'var(--shadow-card)',
        }}>
          {notification.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} style={{ color: '#30d158' }} />}
          {notification.text}
        </div>
      )}

      {/* LEFT — Pages list */}
      <div className="pp-autoposts-pages">
        <div style={{ padding: '20px 16px 12px', borderBottom: '1px solid var(--card-border)' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Publications auto</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>Planifiez vos contenus IA</div>
        </div>
        <div className="pp-autoposts-pages-list" style={{ flex: 1, overflowY: 'auto', padding: '12px 8px' }}>
          {pages.map(p => (
            <PageCard
              key={p.id}
              page={p}
              isActive={activePage?.id === p.id}
              onClick={() => setActivePage(p)}
            />
          ))}
          {pages.length === 0 && (
            <div style={{ padding: '20px 12px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13 }}>
              Aucune Page reliée
            </div>
          )}
        </div>
      </div>

      {/* RIGHT — Config or Empty State */}
      {pages.length === 0 ? (
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 40,
          textAlign: 'center',
          color: 'var(--text-tertiary)',
        }}>
          <Calendar size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
          <h3 style={{ fontSize: 18, fontWeight: 650, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            Aucune Page Facebook disponible
          </h3>
          <p style={{ maxWidth: 420, fontSize: 14, lineHeight: 1.6, margin: '0 0 20px', color: 'var(--text-secondary)' }}>
            Reliez votre Page Facebook dans la section Connexions pour planifier et automatiser vos publications grâce à l’IA.
          </p>
          <Link
            to="/keys"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 20px',
              borderRadius: 10,
              background: '#0a84ff',
              color: '#fff',
              fontSize: 14,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Aller aux Connexions <ExternalLink size={14} />
          </Link>
        </div>
      ) : activePage && localSchedule && !scheduleLoading ? (
        <div className="pp-autoposts-body">

          {/* Config panel */}
          <div className="pp-autoposts-config">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>{activePage.pageName}</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>Configurez vos publications automatiques</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setShowPromptModal(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '9px 18px',
                    borderRadius: 10,
                    background: '#0a84ff',
                    border: 'none',
                    color: '#ffffff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(10, 132, 255, 0.4)',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Settings size={15} /> Configuration
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '9px 18px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#0a84ff',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: saving ? 'wait' : 'pointer',
                  }}
                >
                  {saving ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <CheckCircle2 size={14} />}
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </div>

            {/* Enable toggle */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px 20px',
              background: localSchedule.isEnabled ? 'rgba(48,209,88,0.08)' : 'rgba(255,255,255,0.03)',
              border: `1px solid ${localSchedule.isEnabled ? 'rgba(48,209,88,0.25)' : 'rgba(255,255,255,0.08)'}`,
              borderRadius: 14,
              marginBottom: 24,
            }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 650, color: '#f5f5f7' }}>Publications automatiques</div>
                <div style={{ fontSize: 12, color: '#73747a', marginTop: 2 }}>
                  {localSchedule.isEnabled
                    ? `Actives · ${localSchedule.postTimes?.length || 4} fois par jour`
                    : 'Désactivées — aucune publication programmée'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLocalSchedule(prev => ({ ...prev, isEnabled: !prev.isEnabled }))}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: 20,
                  border: 'none',
                  background: localSchedule.isEnabled ? 'rgba(48,209,88,0.15)' : 'rgba(100,100,110,0.2)',
                  color: localSchedule.isEnabled ? '#30d158' : '#73747a',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {localSchedule.isEnabled ? <Power size={14} /> : <PowerOff size={14} />}
                {localSchedule.isEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Publication Times */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#c7c7cc', marginBottom: 8 }}>
                Horaires de publication
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {(localSchedule.postTimes || []).map((t, i) => (
                  <TimeSlot key={i} time={t} onRemove={() => removeTimeSlot(i)} onChange={v => updateTimeSlot(i, v)} />
                ))}
                {(localSchedule.postTimes || []).length < 8 && (
                  <button
                    type="button"
                    onClick={addTimeSlot}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 12px',
                      background: 'rgba(10,132,255,0.08)',
                      border: '1px dashed rgba(10,132,255,0.3)',
                      borderRadius: 8,
                      color: '#0a84ff',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={12} /> Ajouter un horaire
                  </button>
                )}
              </div>
              <div style={{ fontSize: 11, color: '#73747a', marginTop: 6 }}>
                {(localSchedule.postTimes || []).length} publication{(localSchedule.postTimes || []).length > 1 ? 's' : ''} par jour
              </div>
            </div>

            {/* Consignes de rédaction */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#c7c7cc', marginBottom: 6 }}>
                Consignes de rédaction
              </label>
              <textarea
                value={localSchedule.ai_prompt || ''}
                onChange={e => setLocalSchedule(prev => ({ ...prev, ai_prompt: e.target.value }))}
                rows={4}
                placeholder="Décrivez le style et l’objectif de vos publications..."
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 10,
                  color: '#f5f5f7',
                  fontSize: 13,
                  resize: 'vertical',
                  outline: 'none',
                  fontFamily: 'inherit',
                  boxSizing: 'border-box',
                }}
              />
              <div style={{ fontSize: 11, color: '#73747a', marginTop: 4 }}>
                Précisez le ton, le style et les offres clés à mettre en valeur.
              </div>
            </div>

            {/* Provider & Model */}
            <div className="pp-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Fournisseur d’IA
                </label>
                <select
                  value={localSchedule.ai_provider || localSchedule.defaultProvider || 'groq'}
                  onChange={e => setLocalSchedule(prev => ({
                    ...prev,
                    ai_provider: e.target.value,
                    ai_model: MODELS[e.target.value]?.[0],
                  }))}
                  style={selectStyle}
                >
                  {PROVIDERS.map(o => (
                    <option key={o.value} value={o.value} style={{ background: 'var(--surface)' }}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Modèle
                </label>
                <select
                  value={localSchedule.ai_model || ''}
                  onChange={e => setLocalSchedule(prev => ({ ...prev, ai_model: e.target.value }))}
                  style={selectStyle}
                >
                  {(MODELS[localSchedule.ai_provider || localSchedule.defaultProvider || 'groq'] || []).map(m => (
                    <option key={m} value={m} style={{ background: 'var(--surface)' }}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Language & Products toggle */}
            <div className="pp-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 24 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Langue
                </label>
                <select
                  value={localSchedule.language || 'fr'}
                  onChange={e => setLocalSchedule(prev => ({ ...prev, language: e.target.value }))}
                  style={selectStyle}
                >
                  {LANGUAGES.map(o => (
                    <option key={o.value} value={o.value} style={{ background: '#1c1c1e' }}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#c7c7cc', marginBottom: 6 }}>
                  Catalogue produits
                </label>
                <button
                  type="button"
                  onClick={() => setLocalSchedule(prev => ({ ...prev, includeProducts: !prev.includeProducts }))}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    background: localSchedule.includeProducts ? 'rgba(10,132,255,0.08)' : 'rgba(255,255,255,0.05)',
                    border: `1px solid ${localSchedule.includeProducts ? 'rgba(10,132,255,0.3)' : 'rgba(255,255,255,0.1)'}`,
                    borderRadius: 10,
                    color: localSchedule.includeProducts ? '#0a84ff' : '#73747a',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  {localSchedule.includeProducts ? '✓ Produits inclus' : '✗ Sans produits'}
                </button>
              </div>
            </div>

            {/* Preview & Instant Publish */}
            <div style={{
              padding: 'clamp(14px, 2vw, 20px)',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: 14,
            }}>
              <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--text-primary)', marginBottom: 12 }}>
                Aperçu d’une publication
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: (previewContent || previewTitle) ? 12 : 0 }}>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '9px 16px',
                    borderRadius: 10,
                    border: '1px solid rgba(10,132,255,0.3)',
                    background: 'rgba(10,132,255,0.08)',
                    color: '#0a84ff',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: generating ? 'wait' : 'pointer',
                  }}
                >
                  {generating ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={14} />}
                  {generating ? 'Génération…' : 'Générer un aperçu'}
                </button>
                {previewContent && (
                  <button
                    type="button"
                    onClick={handlePublishNow}
                    disabled={publishing}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '9px 16px',
                      borderRadius: 10,
                      border: 'none',
                      background: '#30d158',
                      color: '#fff',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: publishing ? 'wait' : 'pointer',
                    }}
                  >
                    {publishing ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={14} />}
                    {publishing ? 'Publication…' : 'Publier maintenant'}
                  </button>
                )}
              </div>
              {(previewContent || previewTitle) && (
                <div style={{
                  padding: 14,
                  background: 'rgba(255,255,255,0.03)',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.07)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}>
                  {previewSource && (
                    <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>
                      Article importé depuis la BD : {previewSource.title}
                    </div>
                  )}

                  {previewImageUrl && (
                    <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', maxHeight: 240 }}>
                      <img
                        src={previewImageUrl}
                        alt={previewTitle || 'Photo article'}
                        style={{ width: '100%', maxHeight: 240, objectFit: 'cover', display: 'block' }}
                        onError={e => { e.currentTarget.style.display = 'none'; }}
                      />
                    </div>
                  )}

                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: '#9ca3af', marginBottom: 4, fontWeight: 600 }}>
                      Titre de l’article
                    </label>
                    <input
                      type="text"
                      value={previewTitle}
                      onChange={e => setPreviewTitle(e.target.value)}
                      placeholder="Titre de la publication…"
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.09)',
                        borderRadius: 8,
                        color: '#f5f5f7',
                        fontSize: 14,
                        fontWeight: 700,
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: '#9ca3af', marginBottom: 4, fontWeight: 600 }}>
                      Lien de la photo (facultatif)
                    </label>
                    <input
                      type="text"
                      value={previewImageUrl}
                      onChange={e => setPreviewImageUrl(e.target.value)}
                      placeholder="https://... (photo de l’article)"
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.09)',
                        borderRadius: 8,
                        color: '#9ca3af',
                        fontSize: 12,
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: '#9ca3af', marginBottom: 4, fontWeight: 600 }}>
                      Contenu adapté
                    </label>
                    <textarea
                      value={previewContent}
                      onChange={e => setPreviewContent(e.target.value)}
                      rows={6}
                      style={{
                        width: '100%',
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.09)',
                        borderRadius: 8,
                        padding: '8px 10px',
                        color: '#f5f5f7',
                        fontSize: 14,
                        lineHeight: 1.6,
                        resize: 'vertical',
                        outline: 'none',
                        fontFamily: 'inherit',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* History column */}
          <div className="pp-autoposts-history">
            <div style={{
              fontSize: 15,
              fontWeight: 650,
              color: 'var(--text-primary)',
              marginBottom: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              <Calendar size={16} />
              Historique
            </div>
            {history.length === 0 ? (
              <div style={{
                padding: 20,
                background: 'rgba(255,255,255,0.03)',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.06)',
                color: '#73747a',
                fontSize: 13,
                textAlign: 'center',
              }}>
                Aucune publication générée
              </div>
            ) : (
              history.map(item => <HistoryCard key={item.id} item={item} />)
            )}
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#73747a' }}>
          <Loader2 size={28} style={{ animation: 'spin 1s linear infinite' }} />
        </div>
      )}
      <AiPromptTestModal
        isOpen={showPromptModal}
        onClose={() => setShowPromptModal(false)}
        pageName={activePage?.pageName}
        pageId={activePage?.externalPageId}
        type="autoposts"
        initialPrompt={localSchedule?.ai_prompt}
        onSavePrompt={async (newPrompt) => {
          setLocalSchedule(prev => ({ ...prev, ai_prompt: newPrompt }));
          await updatePageSchedule(activePage.externalPageId, {
            ...localSchedule,
            aiPrompt: newPrompt,
          });
        }}
        onTestPrompt={async (testTopic, prompt, options) => {
          return await testAutopostPrompt(activePage.externalPageId, testTopic, prompt, options);
        }}
      />
    </div>
  );
}
