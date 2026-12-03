import { useState, useEffect, useRef, useCallback } from 'react';
import {
  MessageSquare, ChevronRight, Bot, User, Zap, Sparkles, Settings,
  Send, Power, PowerOff, ExternalLink, Loader2, AlertCircle,
  CheckCircle2, ArrowLeft, Phone, Globe, Clock, Users, RefreshCw,
} from 'lucide-react';
import {
  getInboxPages, getPageConversations, getConversationMessages,
  sendManualReply, simulateClientMessage, getAiDraft, setPageAutoReply,
  updatePagePrompt, testPagePrompt,
} from '../api/inboxApi';
import { syncMessages } from '../api/syncApi';
import AiPromptTestModal from '../components/AiPromptTestModal';

/* ─────────────────────────── HELPERS ─────────────────────────── */

function timeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'À l\u2019instant';
  if (diff < 3600) return `${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
  return `${Math.floor(diff / 86400)} j`;
}

function fmt(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/* ─────────────────────────── PAGE CARD ─────────────────────────── */

function PageCard({ page, isActive, onClick, onToggleAutoReply }) {
  const [toggling, setToggling] = useState(false);

  const handleToggle = async (e) => {
    e.stopPropagation();
    setToggling(true);
    try {
      await onToggleAutoReply(page, !page.autoReplyEnabled);
    } finally {
      setToggling(false);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        width: '100%',
        padding: '14px 16px',
        background: isActive ? 'rgba(10, 132, 255, 0.12)' : 'transparent',
        border: isActive ? '1px solid rgba(10, 132, 255, 0.35)' : '1px solid transparent',
        borderRadius: '14px',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all 0.18s ease',
      }}
    >
      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div style={{
          width: 38, height: 38, borderRadius: '50%',
          background: 'linear-gradient(135deg, #1877F2, #0a84ff)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0,
        }}>
          <span style={{ fontSize: 18 }}>📘</span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontWeight: 650, fontSize: 13, color: 'var(--text-primary)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{page.pageName}</div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 1 }}>{page.category}</div>
        </div>
        {page.unreadCount > 0 && (
          <span style={{
            minWidth: 20, height: 20, borderRadius: 10,
            background: '#0a84ff', color: '#fff', fontSize: 10,
            fontWeight: 700, display: 'flex', alignItems: 'center',
            justifyContent: 'center', padding: '0 5px',
          }}>{page.unreadCount}</span>
        )}
        <ChevronRight size={15} color={isActive ? '#0a84ff' : '#4a4b50'} />
      </div>

      {/* Stats row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 11, color: '#73747a', display: 'flex', alignItems: 'center', gap: 4 }}>
          <Users size={11} /> {page.conversationCount} clients
        </span>

        {/* Auto-reply toggle */}
        <button
          type="button"
          onClick={handleToggle}
          disabled={toggling}
          style={{
            marginLeft: 'auto',
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '4px 10px', borderRadius: 20,
            border: 'none', cursor: toggling ? 'wait' : 'pointer',
            fontWeight: 650, fontSize: 11,
            background: page.autoReplyEnabled
              ? 'rgba(48, 209, 88, 0.15)' : 'rgba(255, 69, 58, 0.12)',
            color: page.autoReplyEnabled ? '#30d158' : '#ff453a',
            transition: 'all 0.18s ease',
          }}
          title={page.autoReplyEnabled ? 'Cliquer pour désactiver la réponse automatique' : 'Cliquer pour activer la réponse automatique'}
        >
          {toggling
            ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} />
            : page.autoReplyEnabled
              ? <><Power size={11} /> Actif</>
              : <><PowerOff size={11} /> En pause</>}
        </button>
      </div>
    </button>
  );
}

/* ─────────────────────────── CONVERSATION ROW ─────────────────────────── */

function ConversationRow({ conv, isActive, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex', gap: 10, alignItems: 'center',
        width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box',
        padding: '11px 14px',
        background: isActive ? 'rgba(10, 132, 255, 0.12)' : 'transparent',
        border: 'none', borderRadius: 12,
        cursor: 'pointer', textAlign: 'left',
        borderBottom: '1px solid var(--card-border)',
      }}
    >
      {/* Avatar */}
      <div style={{ position: 'relative', flexShrink: 0 }}>
        {conv.customer_avatar ? (
          <img
            src={conv.customer_avatar}
            alt={conv.customer_name}
            style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }}
            onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
          />
        ) : null}
        <div style={{
          width: 42, height: 42, borderRadius: '50%',
          background: 'linear-gradient(135deg, #0a84ff, #5e5ce6)',
          display: conv.customer_avatar ? 'none' : 'flex',
          alignItems: 'center', justifyContent: 'center',
          fontSize: 17, fontWeight: 700, color: '#fff',
        }}>
          {(conv.customer_name || 'C').charAt(0)}
        </div>
        {/* Online dot */}
        <span style={{
          position: 'absolute', bottom: 1, right: 1,
          width: 10, height: 10, borderRadius: '50%',
          background: '#30d158',
          border: '2px solid var(--canvas)',
        }} />
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{
            fontWeight: conv.unread_count > 0 ? 700 : 500,
            fontSize: 13, color: 'var(--text-primary)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            maxWidth: '65%',
          }}>{conv.customer_name}</span>
          <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>{timeAgo(conv.last_message_at)}</span>
        </div>
        <div style={{
          fontSize: 12, color: 'var(--text-secondary)', marginTop: 2,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {conv.last_message_text || '—'}
        </div>
      </div>

      {conv.unread_count > 0 && (
        <span style={{
          minWidth: 20, height: 20, borderRadius: 10, background: '#0a84ff',
          color: '#fff', fontSize: 10, fontWeight: 700,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px',
          flexShrink: 0,
        }}>{conv.unread_count}</span>
      )}
    </button>
  );
}

/* ─────────────────────────── MESSAGE BUBBLE ─────────────────────────── */

function MessageBubble({ msg }) {
  const isCustomer = msg.senderType === 'CUSTOMER' || msg.sender_type === 'CUSTOMER';
  const isAI = msg.senderType === 'AI' || msg.sender_type === 'AI';
  const isAgent = msg.senderType === 'AGENT' || msg.sender_type === 'AGENT';
  const text = msg.messageText || msg.message_text || '';
  const time = msg.createdAt || msg.created_at;
  const confidence = msg.confidence;
  const groundedProducts = msg.groundedProducts || msg.grounded_products;
  const products = groundedProducts
    ? (typeof groundedProducts === 'string' ? JSON.parse(groundedProducts) : groundedProducts)
    : [];

  if (isCustomer) {
    return (
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginBottom: 10, minWidth: 0 }}>
        <div className="pp-bubble-wrap">
          <div
            dir="auto"
            className="pp-bubble"
            style={{
              borderRadius: '14px 4px 14px 14px',
              background: 'rgba(10, 132, 255, 0.15)',
              border: '1px solid rgba(10, 132, 255, 0.28)',
              color: 'var(--text-primary)',
            }}
          >
            {text}
          </div>
          <div style={{ textAlign: 'right', fontSize: 10, color: 'var(--text-tertiary)', marginTop: 4 }}>{fmt(time)}</div>
        </div>
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          background: 'rgba(10, 132, 255, 0.2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, alignSelf: 'flex-end',
        }}>
          <User size={15} color="#0a84ff" />
        </div>
      </div>
    );
  }

  const bubbleColor = isAI ? '#5e5ce6' : '#0a84ff';

  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 10, minWidth: 0 }}>
      <div style={{
        width: 32, height: 32, borderRadius: '50%',
        background: `${bubbleColor}20`,
        border: `1px solid ${bubbleColor}50`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0, alignSelf: 'flex-end',
      }}>
        {isAI ? <Bot size={15} color={bubbleColor} /> : <User size={15} color={bubbleColor} />}
      </div>
      <div className="pp-bubble-wrap">
        <div style={{
          fontSize: 10, color: 'var(--text-tertiary)', marginBottom: 4, fontWeight: 600,
          textTransform: 'uppercase', letterSpacing: '0.4px',
        }}>
          {isAI ? (msg.senderName || msg.sender_name || 'IA') : 'Vous'}
        </div>
        <div
          dir="auto"
          className="pp-bubble"
          style={{
            borderRadius: '4px 14px 14px 14px',
            background: 'var(--surface-raised)',
            border: '1px solid var(--card-border)',
            color: 'var(--text-primary)',
          }}
        >
          {text}
        </div>

        {/* AI metadata */}
        {isAI && (confidence !== undefined || products.length > 0) && (
          <div style={{
            marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 5,
          }}>
            {confidence !== undefined && (
              <span style={{
                fontSize: 10, padding: '2px 8px', borderRadius: 20,
                background: 'rgba(48, 209, 88, 0.12)', color: '#30d158', fontWeight: 600,
              }}>
                ✓ {Math.round(confidence * 100)}% pertinent
              </span>
            )}
            {products.map((p, i) => (
              <span key={i} style={{
                fontSize: 10, padding: '2px 8px', borderRadius: 20,
                background: 'rgba(94, 92, 230, 0.15)', color: '#a09ef0', fontWeight: 500,
              }}>📦 {p}</span>
            ))}
          </div>
        )}
        <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 4 }}>{fmt(time)}</div>
      </div>
    </div>
  );
}

/* ─────────────────────────── PROFILE PANEL ─────────────────────────── */

function ClientProfile({ conv }) {
  if (!conv) return null;
  return (
    <div className="pp-col-profile">
      <div style={{ padding: '20px 16px', textAlign: 'center' }}>
        {/* Avatar */}
        {conv.customer_avatar ? (
          <img
            src={conv.customer_avatar}
            alt={conv.customer_name}
            style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', marginBottom: 10 }}
            onError={e => { e.target.style.display = 'none'; }}
          />
        ) : (
          <div style={{
            width: 72, height: 72, borderRadius: '50%',
            background: 'linear-gradient(135deg, #0a84ff, #5e5ce6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 28, fontWeight: 700, color: '#fff',
            margin: '0 auto 10px',
          }}>
            {(conv.customer_name || 'C').charAt(0)}
          </div>
        )}

        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{conv.customer_name}</div>
        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>Client Facebook</div>

        {/* Profile link */}
        {conv.customer_profile_url && (
          <a
            href={conv.customer_profile_url}
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              fontSize: 11, color: '#1877F2', marginTop: 8,
              textDecoration: 'none',
            }}
          >
            <Globe size={11} /> Voir le profil
          </a>
        )}
      </div>

      <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ height: 1, background: 'var(--card-border)', margin: '0 -16px' }} />

        {/* Contact info */}
        {conv.customer_contact && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <Phone size={13} color="#73747a" style={{ marginTop: 1, flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: '#a1a1a6', lineHeight: 1.4 }}>{conv.customer_contact}</span>
          </div>
        )}

        {conv.last_message_at && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <Clock size={13} color="#73747a" style={{ marginTop: 1, flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: '#a1a1a6', lineHeight: 1.4 }}>
              Dernier message {timeAgo(conv.last_message_at)}
            </span>
          </div>
        )}

        {/* Status badge */}
        <div style={{
          marginTop: 4, padding: '6px 10px', borderRadius: 10,
          background: 'rgba(48, 209, 88, 0.1)', border: '1px solid rgba(48, 209, 88, 0.2)',
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#30d158', flexShrink: 0 }} />
          <span style={{ fontSize: 11, color: '#30d158', fontWeight: 600 }}>En ligne</span>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── MAIN PAGE ─────────────────────────── */

export default function InboxPage() {
  const [pages, setPages] = useState([]);
  const [activePage, setActivePage] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingPages, setLoadingPages] = useState(true);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [aiDraft, setAiDraft] = useState(null);
  const [notification, setNotification] = useState(null);
  const [mobileView, setMobileView] = useState('pages'); // 'pages' | 'convs' | 'chat'
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const messagesEndRef = useRef(null);

  const handleSyncMessages = useCallback(async () => {
    if (!activePage || syncing) return;
    setSyncing(true);
    try {
      const res = await syncMessages(activePage.externalPageId);
      const data = await getPageConversations(activePage.externalPageId);
      setConversations(data || []);
      const count = res.syncedMessages || 0;
      setNotification({
        type: 'success',
        text: count > 0
          ? `${count} message${count > 1 ? 's' : ''} synchronisé${count > 1 ? 's' : ''} depuis Facebook`
          : 'Boîte de réception à jour avec Facebook',
      });
    } catch (err) {
      setNotification({
        type: 'error',
        text: err.response?.data?.error || err.message || 'Impossible de synchroniser avec Facebook',
      });
    } finally {
      setSyncing(false);
    }
  }, [activePage, syncing]);

  /* Load pages */
  useEffect(() => {
    setLoadingPages(true);
    getInboxPages()
      .then(data => {
        setPages(data || []);
        if (data && data.length > 0) {
          setActivePage(data[0]);
        }
      })
      .catch(() => setNotification({ type: 'error', text: 'Impossible de charger les pages. Vérifiez vos connexions.' }))
      .finally(() => setLoadingPages(false));
  }, []);

  /* Load conversations when page changes */
  useEffect(() => {
    if (!activePage) return;
    setLoadingConvs(true);
    setConversations([]);
    setActiveConv(null);
    setMessages([]);
    getPageConversations(activePage.externalPageId)
      .then(data => setConversations(data || []))
      .catch(() => { })
      .finally(() => setLoadingConvs(false));
  }, [activePage]);

  /* Load messages when conversation changes */
  useEffect(() => {
    if (!activeConv) return;
    setLoadingMsgs(true);
    setMessages([]);
    setAiDraft(null);
    getConversationMessages(activeConv.id)
      .then(data => {
        setMessages(data.messages || []);
        setActiveConv(prev => ({ ...prev, ...data.conversation }));
      })
      .catch(() => { })
      .finally(() => setLoadingMsgs(false));
  }, [activeConv?.id]);

  /* Synchronisation automatique en arrière-plan depuis Facebook toutes les 12 secondes */
  useEffect(() => {
    if (!activePage?.externalPageId) return;

    const interval = setInterval(async () => {
      try {
        await syncMessages(activePage.externalPageId);
        const data = await getPageConversations(activePage.externalPageId);
        if (data) setConversations(data);
        if (activeConv?.id) {
          const msgData = await getConversationMessages(activeConv.id);
          if (msgData?.messages) setMessages(msgData.messages);
        }
      } catch {
        // Synchronisation silencieuse en arrière-plan
      }
    }, 12000);

    return () => clearInterval(interval);
  }, [activePage?.externalPageId, activeConv?.id]);

  /* Auto-scroll to bottom */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  /* Clear notification after 4s */
  useEffect(() => {
    if (!notification) return;
    const t = setTimeout(() => setNotification(null), 4000);
    return () => clearTimeout(t);
  }, [notification]);

  /* Toggle page auto-reply */
  const handleToggleAutoReply = useCallback(async (page, newEnabled) => {
    try {
      await setPageAutoReply(page.externalPageId, newEnabled);
      setPages(prev => prev.map(p =>
        p.externalPageId === page.externalPageId
          ? { ...p, autoReplyEnabled: newEnabled }
          : p
      ));
      if (activePage?.externalPageId === page.externalPageId) {
        setActivePage(prev => ({ ...prev, autoReplyEnabled: newEnabled }));
      }
      setNotification({
        type: 'success',
        text: newEnabled
          ? `✓ Réponse automatique IA activée pour « ${page.pageName} »`
          : `Réponse automatique IA désactivée pour « ${page.pageName} »`,
      });
    } catch {
      setNotification({ type: 'error', text: 'Impossible de modifier ce réglage.' });
    }
  }, [activePage]);

  /* Select conversation */
  const handleSelectConv = useCallback(conv => {
    setActiveConv(conv);
    setReplyText('');
    setAiDraft(null);
    setMobileView('chat');
  }, []);

  /* Send manual reply */
  const handleSendReply = useCallback(async () => {
    if (!replyText.trim() || !activeConv || sending) return;
    setSending(true);
    const text = replyText.trim();
    setReplyText('');
    try {
      const res = await sendManualReply(activeConv.id, text);
      if (res.message) {
        setMessages(prev => [...prev, res.message]);
        setConversations(prev => prev.map(c =>
          c.id === activeConv.id ? { ...c, last_message_text: text, last_message_at: res.message.createdAt } : c
        ));
      }
    } catch {
      setNotification({ type: 'error', text: `Échec de l\u2019envoi. Réessayez.` });
      setReplyText(text);
    } finally {
      setSending(false);
    }
  }, [replyText, activeConv, sending]);

  /* Get AI draft suggestion */
  const handleGetAiDraft = useCallback(async () => {
    if (!activeConv || drafting) return;
    setDrafting(true);
    setAiDraft(null);
    try {
      const draft = await getAiDraft(activeConv.id);
      setAiDraft(draft);
      setReplyText(draft.draftText || '');
    } catch {
      setNotification({ type: 'error', text: 'Impossible de générer une suggestion IA.' });
    } finally {
      setDrafting(false);
    }
  }, [activeConv, drafting]);

  /* ── RENDER ── */

  const activePg = activePage;

  return (
    <div className="pp-workspace-container">
      {/* ── Page header ── */}
      <div className="pp-workspace-header" style={{ flexShrink: 0, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>Messages des clients</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            Répondez aux messages reçus sur vos Pages Facebook. L'IA répond automatiquement si elle est activée.
          </p>
        </div>
        {activePage && (
          <button
            type="button"
            onClick={() => setShowPromptModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              borderRadius: 12,
              background: '#0a84ff',
              border: 'none',
              color: '#ffffff',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(10, 132, 255, 0.45)',
              transition: 'all 0.2s ease',
            }}
          >
            <Settings size={17} />
            Configuration
          </button>
        )}
      </div>

      {/* ── Notification banner ── */}
      {notification && (
        <div style={{
          flexShrink: 0, marginBottom: 10,
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '9px 14px', borderRadius: 12,
          background: notification.type === 'success'
            ? 'rgba(48, 209, 88, 0.12)' : 'rgba(255, 69, 58, 0.12)',
          border: `1px solid ${notification.type === 'success' ? 'rgba(48,209,88,0.3)' : 'rgba(255,69,58,0.3)'}`,
          color: notification.type === 'success' ? '#30d158' : '#ff453a',
          fontSize: 12, fontWeight: 500,
        }}>
          {notification.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
          {notification.text}
        </div>
      )}

      {/* ── Main 3-column layout ── */}
      <div className="pp-split-shell">

        {/* ══ COL 1 — Pages ══ */}
        <div className={`pp-col-pages${mobileView === 'pages' ? ' is-mobile-active' : ''}`}>
          <div className="pp-col-pages-header" style={{ padding: '14px 14px 10px', flexShrink: 0 }}>
            <div style={{
              fontSize: 10, fontWeight: 700, color: 'var(--text-tertiary)',
              textTransform: 'uppercase', letterSpacing: '0.6px',
            }}>
              Vos pages ({pages.length})
            </div>
          </div>

          <div className="pp-col-pages-list" style={{ flex: 1, overflowY: 'auto', padding: '0 10px 10px' }}>
            {loadingPages ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 12 }}>
                <Loader2 size={18} style={{ animation: 'spin 1s linear infinite', marginBottom: 8 }} />
                <div>Chargement…</div>
              </div>
            ) : pages.length === 0 ? (
              <div style={{ padding: 16, textAlign: 'center' }}>
                <MessageSquare size={28} color="var(--text-tertiary)" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Aucune page connectée</div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                  Ajoutez une page dans Connexions
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {pages.map(p => (
                  <PageCard
                    key={p.externalPageId}
                    page={p}
                    isActive={activePg?.externalPageId === p.externalPageId}
                    onClick={() => { setActivePage(p); setMobileView('convs'); }}
                    onToggleAutoReply={handleToggleAutoReply}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pp-split-body">
        {/* ══ COL 2 — Conversations ══ */}
        <div className={`pp-col-list${mobileView === 'convs' ? ' is-mobile-active' : ''}`}>
          {/* Col 2 header */}
          <div style={{
            padding: '12px 14px', flexShrink: 0,
            borderBottom: '1px solid var(--card-border)',
            display: 'flex', alignItems: 'center', gap: 8,
            background: 'var(--col-header-bg)',
          }}>
            <button
              type="button"
              className="pp-mobile-back"
              onClick={() => setMobileView('pages')}
            >
              <ArrowLeft size={13} /> Pages
            </button>
            <span dir="auto" style={{ fontSize: 13, fontWeight: 650, color: 'var(--text-primary)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activePg ? activePg.pageName : 'Sélectionnez une page'}
            </span>
            {activePg && (
              <>
                <button
                  type="button"
                  onClick={handleSyncMessages}
                  disabled={syncing}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 9px',
                    borderRadius: 8,
                    background: 'var(--surface-raised)',
                    border: '1px solid var(--card-border)',
                    color: 'var(--text-primary)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: syncing ? 'wait' : 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  title="Actualiser les messages depuis Facebook"
                >
                  <RefreshCw size={11} style={{ animation: syncing ? 'spin 1s linear infinite' : 'none' }} />
                  {syncing ? 'Sync…' : 'Actualiser'}
                </button>
                <span style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  fontSize: 10, fontWeight: 650, padding: '3px 8px', borderRadius: 20,
                  background: activePg.autoReplyEnabled
                    ? 'rgba(48, 209, 88, 0.12)' : 'rgba(255, 69, 58, 0.1)',
                  color: activePg.autoReplyEnabled ? '#30d158' : '#ff453a',
                }}>
                  {activePg.autoReplyEnabled
                    ? <><Zap size={9} fill="currentColor" /> Actif</>
                    : <><PowerOff size={9} /> En pause</>}
                </span>
              </>
            )}
          </div>

          {/* Conversations list */}
          <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minWidth: 0 }}>
            {!activePg ? (
              <div style={{ padding: 24, textAlign: 'center' }}>
                <Users size={28} color="#3a3b40" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 12, color: '#73747a' }}>Choisissez une Page à gauche</div>
              </div>
            ) : loadingConvs ? (
              <div style={{ padding: 24, textAlign: 'center', color: '#73747a', fontSize: 12 }}>
                <Loader2 size={18} style={{ animation: 'spin 1s linear infinite', marginBottom: 8 }} />
                <div>Chargement des discussions…</div>
              </div>
            ) : conversations.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center' }}>
                <MessageSquare size={28} color="#3a3b40" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 12, color: '#73747a' }}>Aucune discussion</div>
              </div>
            ) : (
              conversations.map(c => (
                <ConversationRow
                  key={c.id}
                  conv={c}
                  isActive={activeConv?.id === c.id}
                  onClick={() => handleSelectConv(c)}
                />
              ))
            )}
          </div>
        </div>

        {/* ══ COL 3 — Chat + Profile ══ */}
        <div className={`pp-col-detail${mobileView === 'chat' ? ' is-mobile-active' : ''}`}>
          {!activeConv ? (
            /* Empty state */
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 12, color: 'var(--text-tertiary)',
            }}>
              <MessageSquare size={48} strokeWidth={1.2} />
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)' }}>Sélectionnez une discussion</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)', maxWidth: 220, textAlign: 'center' }}>
                Choisissez un client dans la liste pour voir ses messages et répondre.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
              {/* Chat column */}
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                {/* Chat header */}
                <div style={{
                  padding: '12px 16px', flexShrink: 0,
                  borderBottom: '1px solid var(--card-border)',
                  display: 'flex', alignItems: 'center', gap: 10,
                  background: 'var(--col-header-bg)',
                  flexWrap: 'wrap',
                }}>
                  <button
                    type="button"
                    className="pp-mobile-back"
                    onClick={() => setMobileView('convs')}
                  >
                    <ArrowLeft size={13} /> Discussions
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 650, fontSize: 14, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {activeConv.customer_name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {activePg?.pageName} • {messages.length} messages
                    </div>
                  </div>

                  {/* Auto-reply badge */}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 5,
                    padding: '5px 10px', borderRadius: 20,
                    fontSize: 11, fontWeight: 650,
                    background: activePg?.autoReplyEnabled
                      ? 'rgba(48, 209, 88, 0.1)' : 'rgba(255, 165, 0, 0.1)',
                    color: activePg?.autoReplyEnabled ? '#30d158' : '#ffa500',
                  }}>
                    {activePg?.autoReplyEnabled
                      ? <><Bot size={12} /> IA répond automatiquement</>
                      : <><PowerOff size={12} /> Réponse manuelle</>}
                  </div>
                </div>

                {/* Messages area */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
                  {loadingMsgs ? (
                    <div style={{ textAlign: 'center', paddingTop: 40, color: 'var(--text-tertiary)', fontSize: 12 }}>
                      <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
                    </div>
                  ) : messages.length === 0 ? (
                    <div style={{ textAlign: 'center', paddingTop: 40, color: 'var(--text-tertiary)', fontSize: 12 }}>
                      Aucun message dans cette discussion.
                    </div>
                  ) : (
                    messages.map((m, i) => (
                      <MessageBubble key={m.id || i} msg={m} />
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply bar */}
                <div style={{
                  flexShrink: 0,
                  borderTop: '1px solid var(--card-border)',
                  background: 'var(--col-header-bg)',
                  padding: '12px 16px',
                }}>
                  {/* AI Draft strip */}
                  {aiDraft && (
                    <div style={{
                      marginBottom: 10, padding: '8px 12px', borderRadius: 10,
                      background: 'rgba(94, 92, 230, 0.12)',
                      border: '1px solid rgba(94, 92, 230, 0.25)',
                      display: 'flex', alignItems: 'center', gap: 8, fontSize: 11,
                    }}>
                      <Bot size={13} color="#a09ef0" />
                      <span style={{ color: 'var(--text-secondary)', flex: 1 }}>
                        Suggestion IA — {Math.round((aiDraft.confidence || 0.9) * 100)}% pertinent
                        {aiDraft.groundedProducts?.length > 0 && ` · ${aiDraft.groundedProducts.join(', ')}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAiDraft(null)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 12 }}
                      >✕</button>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    {/* AI suggestion button */}
                    <button
                      type="button"
                      onClick={handleGetAiDraft}
                      disabled={drafting}
                      title="Générer une suggestion IA"
                      style={{
                        padding: '10px 12px', borderRadius: 10, border: 'none',
                        background: 'rgba(94, 92, 230, 0.15)',
                        color: '#a09ef0', cursor: drafting ? 'wait' : 'pointer',
                        display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600,
                        flexShrink: 0,
                      }}
                    >
                      {drafting
                        ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                        : <Sparkles size={14} />}
                      Suggestion IA
                    </button>

                    {/* Text input */}
                    <textarea
                      dir="auto"
                      value={replyText}
                      onChange={e => setReplyText(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendReply();
                        }
                      }}
                      placeholder="Votre réponse… (Entrée pour envoyer)"
                      rows={2}
                      style={{
                        flex: '1 1 200px', minWidth: 0, resize: 'none',
                        padding: '10px 14px', borderRadius: 10,
                        background: 'var(--surface-raised)',
                        border: '1px solid var(--line-strong)',
                        color: 'var(--text-primary)', fontSize: 13, lineHeight: 1.4,
                        outline: 'none',
                      }}
                    />

                    {/* Send button */}
                    <button
                      type="button"
                      onClick={handleSendReply}
                      disabled={!replyText.trim() || sending}
                      style={{
                        padding: '10px 16px', borderRadius: 10, border: 'none',
                        background: replyText.trim()
                          ? 'linear-gradient(135deg, #0a84ff, #5e5ce6)'
                          : 'rgba(255,255,255,0.08)',
                        color: replyText.trim() ? '#fff' : '#4a4b50',
                        cursor: replyText.trim() && !sending ? 'pointer' : 'not-allowed',
                        display: 'flex', alignItems: 'center', gap: 5,
                        fontSize: 13, fontWeight: 700, flexShrink: 0,
                        boxShadow: replyText.trim() ? '0 4px 16px rgba(10,132,255,0.3)' : 'none',
                      }}
                    >
                      {sending
                        ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                        : <Send size={14} />}
                      Envoyer
                    </button>
                  </div>
                </div>
              </div>

              {/* Client profile panel */}
              <ClientProfile conv={activeConv} />
            </div>
          )}
        </div>
        </div>
      </div>

      <AiPromptTestModal
        isOpen={showPromptModal}
        onClose={() => setShowPromptModal(false)}
        pageName={activePage?.pageName}
        pageId={activePage?.externalPageId}
        type="messages"
        initialPrompt={activePage?.messagesPrompt}
        onSavePrompt={async (newPrompt) => {
          await updatePagePrompt(activePage.externalPageId, newPrompt);
          setPages(prev => prev.map(p => p.id === activePage.id ? { ...p, messagesPrompt: newPrompt } : p));
          setActivePage(prev => ({ ...prev, messagesPrompt: newPrompt }));
        }}
        onTestPrompt={async (testMessage, prompt, options) => {
          return await testPagePrompt(activePage.externalPageId, testMessage, prompt, options);
        }}
      />

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

