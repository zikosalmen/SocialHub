import { useState, useEffect, useRef, useCallback } from 'react';
import {
  MessageSquare, Bot, User, Zap, Sparkles, Send, Power, PowerOff,
  ExternalLink, Loader2, AlertCircle, CheckCircle2, FileText, Settings, RefreshCw, ArrowLeft,
} from 'lucide-react';
import {
  getCommentPages, setCommentAutoReply, getPageComments,
  replyToComment, getAiCommentDraft, replyCommentWithAi, replyAllComments,
  updateCommentPagePrompt, testCommentPagePrompt,
} from '../api/commentsApi';
import { syncComments } from '../api/syncApi';
import AiPromptTestModal from '../components/AiPromptTestModal';

function timeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'À l’instant';
  if (diff < 3600) return `${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
  return `${Math.floor(diff / 86400)} j`;
}

function fmt(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function Avatar({ name, avatar, size = 36 }) {
  const [err, setErr] = useState(false);
  if (avatar && !err) {
    return (
      <img
        src={avatar}
        alt={name}
        onError={() => setErr(true)}
        style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
      />
    );
  }
  const initials = (name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: 'linear-gradient(135deg,#0a84ff,#30d158)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: size * 0.36,
      fontWeight: 700,
      color: '#fff',
      flexShrink: 0,
    }}>
      {initials}
    </div>
  );
}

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
        gap: 10,
        width: '100%',
        padding: '14px 16px',
        background: isActive ? 'rgba(10,132,255,0.12)' : 'transparent',
        border: isActive ? '1px solid rgba(10,132,255,0.35)' : '1px solid transparent',
        borderRadius: 14,
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all 0.18s ease',
        marginBottom: 6,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{
          width: 38,
          height: 38,
          borderRadius: '50%',
          background: 'linear-gradient(135deg,#1877F2,#0a84ff)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          <span style={{ fontSize: 18 }}>📘</span>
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
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 1 }}>
            {page.commentCount} commentaire{page.commentCount !== 1 ? 's' : ''}
          </div>
        </div>
        {page.unreadCount > 0 && (
          <span style={{
            minWidth: 20,
            height: 20,
            borderRadius: 10,
            background: '#ff453a',
            color: '#fff',
            fontSize: 11,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 5px',
          }}>
            {page.unreadCount}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11, color: '#73747a' }}>Réponse IA auto</span>
        <button
          type="button"
          onClick={handleToggle}
          disabled={toggling}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            padding: '4px 10px',
            borderRadius: 20,
            border: 'none',
            cursor: toggling ? 'wait' : 'pointer',
            background: page.autoReplyEnabled ? 'rgba(48,209,88,0.15)' : 'rgba(100,100,110,0.2)',
            color: page.autoReplyEnabled ? '#30d158' : '#73747a',
            fontSize: 11,
            fontWeight: 600,
            transition: 'all 0.18s ease',
          }}
        >
          {toggling ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} /> : page.autoReplyEnabled ? <Power size={11} /> : <PowerOff size={11} />}
          {page.autoReplyEnabled ? 'Actif' : 'En pause'}
        </button>
      </div>
    </button>
  );
}

function CommentRow({ comment, isActive, onClick, onReplyAi, isReplyingAi }) {
  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); }}
      style={{
        display: 'flex',
        gap: 10,
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        padding: '12px 14px',
        background: isActive ? 'rgba(10,132,255,0.08)' : 'transparent',
        border: isActive ? '1px solid rgba(10,132,255,0.25)' : '1px solid transparent',
        borderRadius: 12,
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all 0.15s ease',
        marginBottom: 6,
      }}
    >
      <Avatar name={comment.commenter_name} avatar={comment.commenter_avatar} size={40} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
          <span style={{
            fontWeight: 650,
            fontSize: 13,
            color: 'var(--text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: 140,
          }}>
            {comment.commenter_name}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-tertiary)', flexShrink: 0 }}>
            {timeAgo(comment.created_at)}
          </span>
        </div>
        <div style={{
          fontSize: 11,
          color: 'var(--text-tertiary)',
          marginBottom: 4,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          <FileText size={10} style={{ marginRight: 4, verticalAlign: 'middle' }} />
          {(comment.post_preview || '').slice(0, 38)}…
        </div>
        <div style={{
          fontSize: 12,
          color: comment.is_read ? 'var(--text-secondary)' : 'var(--text-primary)',
          fontWeight: comment.is_read ? 400 : 500,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {comment.comment_text}
        </div>

        {/* Reply status or Per-comment AI button */}
        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {comment.reply_text ? (
            <div style={{ fontSize: 11, color: '#30d158', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
              <CheckCircle2 size={11} /> Répondu
            </div>
          ) : (
            <>
              {!comment.is_read ? (
                <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#0a84ff' }} />
              ) : <div />}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReplyAi(comment);
                }}
                disabled={isReplyingAi}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 9px',
                  borderRadius: 8,
                  background: 'rgba(10,132,255,0.12)',
                  border: '1px solid rgba(10,132,255,0.3)',
                  color: '#0a84ff',
                  fontSize: 11,
                  fontWeight: 650,
                  cursor: isReplyingAi ? 'wait' : 'pointer',
                  transition: 'all 0.15s ease',
                  marginLeft: 'auto',
                }}
                title="Répondre automatiquement à ce commentaire avec le modèle IA"
              >
                {isReplyingAi ? (
                  <>
                    <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} />
                    <span>Rédaction...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={11} />
                    <span>Répondre avec l’IA</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CommentsPage() {
  const [pages, setPages] = useState([]);
  const [activePage, setActivePage] = useState(null);
  const [comments, setComments] = useState([]);
  const [activeComment, setActiveComment] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState(null);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [batchProcessing, setBatchProcessing] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState('');
  const [replyingCommentId, setReplyingCommentId] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [mobileView, setMobileView] = useState('list'); // 'pages' | 'list' | 'detail'
  const textareaRef = useRef(null);

  const notify = useCallback((type, text) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  useEffect(() => {
    getCommentPages()
      .then(data => {
        setPages(data || []);
        if (data && data.length > 0) setActivePage(data[0]);
      })
      .catch(() => notify('error', 'Impossible de charger les pages'))
      .finally(() => setLoading(false));
  }, [notify]);

  useEffect(() => {
    if (!activePage) return;
    getPageComments(activePage.externalPageId)
      .then(data => {
        setComments(data || []);
        if (data && data.length > 0) setActiveComment(null);
      })
      .catch(() => notify('error', 'Impossible de charger les commentaires'));
  }, [activePage?.externalPageId, notify]);

  // Synchroniser le compteur de commentaires affiché dans la colonne Pages
  useEffect(() => {
    if (!activePage) return;
    const total = comments.length;
    const unread = comments.filter(c => !c.is_read && !c.reply_text).length;
    setPages(prev => prev.map(p => p.id === activePage.id ? { ...p, commentCount: total, unreadCount: unread } : p));
  }, [comments, activePage?.id]);

  /* Synchronisation immédiate à l'ouverture puis toutes les 20 secondes */
  useEffect(() => {
    if (!activePage?.externalPageId) return;
    let cancelled = false;

    const runSync = async () => {
      try {
        await syncComments(activePage.externalPageId);
        if (cancelled) return;
        const data = await getPageComments(activePage.externalPageId);
        if (!cancelled && data) setComments(data);
      } catch {
        // Synchronisation silencieuse en arrière-plan
      }
    };

    runSync();
    const interval = setInterval(runSync, 20000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activePage?.externalPageId]);

  const handleToggleAutoReply = useCallback(async (page, enabled) => {
    try {
      await setCommentAutoReply(page.externalPageId, enabled);
      setPages(prev => prev.map(p => p.id === page.id ? { ...p, autoReplyEnabled: enabled } : p));
      if (activePage?.id === page.id) setActivePage(prev => ({ ...prev, autoReplyEnabled: enabled }));
      notify('success', enabled ? 'IA activée pour cette page' : 'IA désactivée pour cette page');
    } catch {
      notify('error', 'Impossible de modifier le réglage');
    }
  }, [activePage, notify]);

  const handleSelectComment = (comment) => {
    setActiveComment(comment);
    setReplyText(comment.reply_text || '');
    setComments(prev => prev.map(c => c.id === comment.id ? { ...c, is_read: 1 } : c));
    setMobileView('detail');
  };

  const handleSendReply = useCallback(async () => {
    if (!replyText.trim() || !activeComment || sending) return;
    const text = replyText.trim();
    setReplyText('');
    setSending(true);
    try {
      const res = await replyToComment(activeComment.id, text);
      setActiveComment(res.comment);
      setComments(prev => prev.map(c => c.id === activeComment.id ? res.comment : c));
      notify('success', res.sentToFacebook ? 'Réponse publiée sur Facebook' : 'Réponse enregistrée');
    } catch (err) {
      setReplyText(text);
      notify('error', err.response?.data?.error || 'Échec de l’envoi. Réessayez.');
    } finally {
      setSending(false);
    }
  }, [replyText, activeComment, sending, notify]);

  const handleGetAiDraft = useCallback(async () => {
    if (!activeComment || drafting) return;
    setDrafting(true);
    try {
      const res = await getAiCommentDraft(activeComment.id);
      setReplyText(res.draft);
      setActiveComment(prev => ({ ...prev, ai_draft_text: res.draft, ai_confidence: res.confidence }));
      textareaRef.current?.focus();
      notify('success', `Suggestion IA prête (${Math.round((res.confidence || 0.9) * 100)}%)`);
    } catch {
      notify('error', 'L’IA n’a pas pu générer de suggestion');
    } finally {
      setDrafting(false);
    }
  }, [activeComment, drafting, notify]);

  const handleReplySingleWithAi = useCallback(async (comment) => {
    if (!comment || replyingCommentId) return;
    setReplyingCommentId(comment.id);
    try {
      const res = await replyCommentWithAi(comment.id);
      if (res.ok && res.comment) {
        setComments(prev => prev.map(c => c.id === comment.id ? res.comment : c));
        if (activeComment?.id === comment.id) {
          setActiveComment(res.comment);
          setReplyText(res.comment.reply_text || '');
        }
        notify('success', `Réponse envoyée à ${comment.commenter_name}`);
      } else {
        notify('error', res.error || 'Erreur lors de la réponse');
      }
    } catch (err) {
      notify('error', err.response?.data?.error || 'Erreur lors de la réponse avec l’assistant');
    } finally {
      setReplyingCommentId(null);
    }
  }, [activeComment, replyingCommentId, notify]);

  const handleReplyAllWithAi = useCallback(async () => {
    const pending = comments.filter(c => !c.reply_text);
    if (pending.length === 0 || batchProcessing) return;
    setBatchProcessing(true);
    let successCount = 0;

    for (let i = 0; i < pending.length; i++) {
      const c = pending[i];
      setBatchProgressText(`Réponse ${i + 1}/${pending.length} : ${c.commenter_name}...`);
      setReplyingCommentId(c.id);
      try {
        const res = await replyCommentWithAi(c.id);
        if (res.ok && res.comment) {
          successCount++;
          setComments(prev => prev.map(item => item.id === c.id ? res.comment : item));
          if (activeComment?.id === c.id) {
            setActiveComment(res.comment);
            setReplyText(res.comment.reply_text || '');
          }
        }
      } catch (err) {
        console.error('Erreur reply AI batch:', err);
      }
      await new Promise(r => setTimeout(r, 350));
    }

    setReplyingCommentId(null);
    setBatchProcessing(false);
    setBatchProgressText('');
    notify('success', `${successCount} commentaire${successCount > 1 ? 's ont été traités' : ' a été traité'} avec succès`);
  }, [comments, batchProcessing, activeComment, notify]);

  const handleSyncComments = useCallback(async () => {
    if (!activePage || syncing) return;
    setSyncing(true);
    try {
      const res = await syncComments(activePage.externalPageId);
      const data = await getPageComments(activePage.externalPageId);
      setComments(data || []);
      const count = res.syncedComments || 0;
      notify('success', count > 0
        ? `${count} nouveau${count > 1 ? 'x' : ''} commentaire${count > 1 ? 's' : ''} synchronisé${count > 1 ? 's' : ''} depuis Facebook`
        : 'Commentaires à jour avec Facebook');
    } catch (err) {
      notify('error', err.response?.data?.error || err.message || 'Impossible de synchroniser avec Facebook');
    } finally {
      setSyncing(false);
    }
  }, [activePage, syncing, notify]);

  // Group comments by post
  const commentsByPost = {};
  comments.forEach(c => {
    if (!commentsByPost[c.external_post_id]) {
      commentsByPost[c.external_post_id] = { preview: c.post_preview, comments: [] };
    }
    commentsByPost[c.external_post_id].comments.push(c);
  });

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: '#73747a' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    );
  }

  return (
    <div className="pp-workspace-container">
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>

      {notification && (
        <div style={{
          position: 'fixed',
          top: 20,
          right: 20,
          zIndex: 9999,
          maxWidth: 'calc(100vw - 32px)',
          padding: '12px 18px',
          borderRadius: 12,
          background: notification.type === 'error' ? 'rgba(255,69,58,0.95)' : 'var(--surface-raised)',
          border: `1px solid ${notification.type === 'error' ? '#ff6b6b' : '#30d158'}`,
          color: notification.type === 'error' ? '#fff' : 'var(--text-primary)',
          fontSize: 13,
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          backdropFilter: 'blur(12px)',
          boxShadow: 'var(--shadow-card)',
        }}>
          {notification.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} style={{ color: '#30d158' }} />}
          <span>{notification.text}</span>
        </div>
      )}

      <div className="pp-split-shell">
        {/* LEFT — Pages list */}
        <div className={`pp-col-pages${mobileView === 'pages' ? ' is-mobile-active' : ''}`}>
          <div className="pp-col-pages-header" style={{ padding: '18px 16px 12px', borderBottom: '1px solid var(--card-border)' }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Commentaires</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>Répondez à vos visiteurs</div>
          </div>
          <div className="pp-col-pages-list" style={{ flex: 1, overflowY: 'auto', padding: '10px 8px' }}>
            {pages.map(p => (
              <PageCard
                key={p.id}
                page={p}
                isActive={activePage?.id === p.id}
                onClick={() => {
                  setActivePage(p);
                  setActiveComment(null);
                  setReplyText('');
                  setComments([]);
                  setMobileView('list');
                }}
                onToggleAutoReply={handleToggleAutoReply}
              />
            ))}
            {pages.length === 0 && (
              <div style={{ padding: '24px 16px', textAlign: 'center' }}>
                <MessageSquare size={28} color="var(--text-tertiary)" style={{ margin: '0 auto 8px', display: 'block' }} />
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Aucune page connectée</div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4, lineHeight: 1.4 }}>
                  Connectez votre Page Facebook dans <strong>Connexions</strong>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* MIDDLE + RIGHT */}
        <div className="pp-split-body">
          {/* MIDDLE — Comments list */}
          <div className={`pp-col-list${mobileView === 'list' ? ' is-mobile-active' : ''}`}>
            {activePage ? (
              <>
                <div style={{
                  padding: '12px 14px',
                  borderBottom: '1px solid var(--card-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  background: 'var(--col-header-bg)',
                  flexShrink: 0,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <button
                      type="button"
                      className="pp-mobile-back"
                      onClick={() => setMobileView('pages')}
                    >
                      <ArrowLeft size={13} /> Pages
                    </button>
                    <span style={{ fontSize: 16, flexShrink: 0 }}>📘</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        dir="auto"
                        style={{
                          fontSize: 13.5,
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {activePage.pageName}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                        {comments.length} commentaire{comments.length !== 1 ? 's' : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <button
                      type="button"
                      onClick={handleSyncComments}
                      disabled={syncing}
                      style={{
                        flex: '1 1 0',
                        minWidth: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '7px 8px',
                        borderRadius: 9,
                        background: 'var(--surface-raised)',
                        border: '1px solid var(--card-border)',
                        color: 'var(--text-primary)',
                        fontSize: 12,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        cursor: syncing ? 'wait' : 'pointer',
                        transition: 'all 0.2s ease',
                      }}
                      title="Actualiser depuis la vraie Page Facebook"
                    >
                      <RefreshCw size={13} style={{ animation: syncing ? 'spin 1s linear infinite' : 'none', flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{syncing ? 'Sync…' : 'Actualiser'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPromptModal(true)}
                      style={{
                        flex: '1 1 0',
                        minWidth: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '7px 8px',
                        borderRadius: 9,
                        background: '#0a84ff',
                        border: 'none',
                        color: '#ffffff',
                        fontSize: 12,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                        boxShadow: '0 4px 12px rgba(10, 132, 255, 0.35)',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      <Settings size={14} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Configuration</span>
                    </button>
                  </div>
                </div>

            {/* Banner whenever pending unanswered comments exist */}
            {(!activePage.autoReplyEnabled || comments.filter(c => !c.reply_text).length > 0) && (
              <div style={{
                margin: '8px 10px 4px',
                padding: '10px 12px',
                background: 'linear-gradient(135deg, rgba(10,132,255,0.12), rgba(48,209,88,0.06))',
                border: '1px solid rgba(10,132,255,0.25)',
                borderRadius: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Sparkles size={13} color="#0a84ff" />
                    <span style={{ fontSize: 12, fontWeight: 650, color: 'var(--text-primary)' }}>
                      {comments.filter(c => !c.reply_text).length > 0
                        ? `${comments.filter(c => !c.reply_text).length} en attente`
                        : 'Tous les commentaires sont traités'}
                    </span>
                  </div>
                  <span style={{
                    fontSize: 10,
                    padding: '2px 7px',
                    borderRadius: 10,
                    background: activePage.autoReplyEnabled ? 'rgba(48,209,88,0.15)' : 'rgba(255,69,58,0.15)',
                    color: activePage.autoReplyEnabled ? '#30d158' : '#ff453a',
                    fontWeight: 650,
                  }}>
                    {activePage.autoReplyEnabled ? 'Auto actif' : 'En pause'}
                  </span>
                </div>

                {comments.filter(c => !c.reply_text).length > 0 && (
                  <button
                    type="button"
                    onClick={handleReplyAllWithAi}
                    disabled={batchProcessing}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 7,
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'linear-gradient(135deg, #0a84ff, #0070df)',
                      color: '#ffffff',
                      border: 'none',
                      fontSize: 12,
                      fontWeight: 650,
                      cursor: batchProcessing ? 'wait' : 'pointer',
                      boxShadow: '0 2px 8px rgba(10,132,255,0.35)',
                      transition: 'all 0.18s ease',
                    }}
                  >
                    {batchProcessing ? (
                      <>
                        <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                        <span>{batchProgressText || 'Réponses en cours...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={13} />
                        <span>Répondre à tous ({comments.filter(c => !c.reply_text).length})</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '8px', minWidth: 0 }}>
              {Object.entries(commentsByPost).map(([postId, group]) => (
                <div key={postId} style={{ marginBottom: 16, minWidth: 0, maxWidth: '100%' }}>
                  <div style={{
                    padding: '6px 8px',
                    marginBottom: 4,
                    background: 'rgba(255,255,255,0.03)',
                    borderRadius: 8,
                    fontSize: 11,
                    color: 'var(--text-tertiary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    minWidth: 0,
                    maxWidth: '100%',
                    overflow: 'hidden',
                  }}>
                    <FileText size={10} style={{ flexShrink: 0 }} />
                    <span dir="auto" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {group.preview || 'Publication'}
                    </span>
                  </div>
                  {group.comments.map(c => (
                    <CommentRow
                      key={c.id}
                      comment={c}
                      isActive={activeComment?.id === c.id}
                      onClick={() => handleSelectComment(c)}
                      onReplyAi={handleReplySingleWithAi}
                      isReplyingAi={replyingCommentId === c.id}
                    />
                  ))}
                </div>
              ))}
              {comments.length === 0 && (
                <div style={{ padding: 20, color: '#73747a', fontSize: 13, textAlign: 'center' }}>
                  Aucun commentaire
                </div>
              )}
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#73747a', fontSize: 13 }}>
            Sélectionnez une page
          </div>
        )}
      </div>

      {/* RIGHT — Detail + reply */}
      <div className={`pp-col-detail${mobileView === 'detail' ? ' is-mobile-active' : ''}`}>
        {activeComment ? (
          <>
            <div style={{
              padding: '12px 16px',
              borderBottom: '1px solid var(--card-border)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'var(--col-header-bg)',
              flexShrink: 0,
            }}>
              <button
                type="button"
                className="pp-mobile-back"
                onClick={() => setMobileView('list')}
              >
                <ArrowLeft size={13} /> Retour
              </button>
              <Avatar name={activeComment.commenter_name} avatar={activeComment.commenter_avatar} size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeComment.commenter_name}</div>
                <div dir="auto" style={{ fontSize: 11, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {fmt(activeComment.created_at)} · {activeComment.post_preview || 'Publication'}
                </div>
              </div>
              {activeComment.commenter_profile_url && (
                <a
                  href={activeComment.commenter_profile_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ marginLeft: 'auto', color: 'var(--text-tertiary)', flexShrink: 0 }}
                >
                  <ExternalLink size={14} />
                </a>
              )}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Original comment */}
              <div style={{ display: 'flex', gap: 10, minWidth: 0 }}>
                <Avatar name={activeComment.commenter_name} avatar={activeComment.commenter_avatar} size={32} />
                <div className="pp-bubble-wrap">
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4 }}>
                    {activeComment.commenter_name} · {fmt(activeComment.created_at)}
                  </div>
                  <div
                    dir="auto"
                    className="pp-bubble"
                    style={{
                      background: 'var(--surface-raised)',
                      border: '1px solid var(--card-border)',
                      borderRadius: '4px 14px 14px 14px',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {activeComment.comment_text}
                  </div>
                </div>
              </div>

              {/* AI Draft bubble */}
              {activeComment.ai_draft_text && !activeComment.reply_text && (
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', minWidth: 0 }}>
                  <div className="pp-bubble-wrap">
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4, textAlign: 'right' }}>
                      <Zap size={10} style={{ marginRight: 4 }} />
                      Suggestion IA · {Math.round((activeComment.ai_confidence || 0.9) * 100)}%
                    </div>
                    <div
                      dir="auto"
                      className="pp-bubble"
                      style={{
                        background: 'rgba(10,132,255,0.12)',
                        border: '1px solid rgba(10,132,255,0.25)',
                        borderRadius: '14px 4px 14px 14px',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {activeComment.ai_draft_text}
                    </div>
                  </div>
                  <div style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: 'rgba(10,132,255,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Bot size={16} color="#0a84ff" />
                  </div>
                </div>
              )}

              {/* Sent reply */}
              {activeComment.reply_text && (
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', minWidth: 0 }}>
                  <div className="pp-bubble-wrap">
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4, textAlign: 'right' }}>
                      Vous · {fmt(activeComment.reply_sent_at)}
                      <CheckCircle2 size={10} style={{ marginLeft: 6, color: '#30d158', verticalAlign: 'middle' }} />
                    </div>
                    <div
                      dir="auto"
                      className="pp-bubble"
                      style={{
                        background: 'rgba(48,209,88,0.12)',
                        border: '1px solid rgba(48,209,88,0.25)',
                        borderRadius: '14px 4px 14px 14px',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {activeComment.reply_text}
                    </div>
                  </div>
                  <div style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: 'rgba(48,209,88,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <User size={16} color="#30d158" />
                  </div>
                </div>
              )}
            </div>

            {/* Reply bar */}
            {!activeComment.reply_text && (
              <div style={{
                padding: '12px 20px',
                borderTop: '1px solid var(--card-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleReplySingleWithAi(activeComment)}
                    disabled={replyingCommentId === activeComment.id || batchProcessing}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 16px',
                      borderRadius: 10,
                      border: 'none',
                      background: 'linear-gradient(135deg, #0a84ff, #0066d6)',
                      color: '#ffffff',
                      fontSize: 12,
                      fontWeight: 650,
                      cursor: (replyingCommentId === activeComment.id || batchProcessing) ? 'wait' : 'pointer',
                      boxShadow: '0 2px 8px rgba(10,132,255,0.3)',
                      transition: 'all 0.18s ease',
                    }}
                  >
                    {replyingCommentId === activeComment.id ? (
                      <>
                        <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                        <span>Rédaction par l’IA...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={13} />
                        <span>Répondre avec l’IA</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleGetAiDraft}
                    disabled={drafting || replyingCommentId === activeComment.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '7px 14px',
                      borderRadius: 10,
                      border: '1px solid rgba(10,132,255,0.3)',
                      background: 'rgba(10,132,255,0.08)',
                      color: '#0a84ff',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: drafting ? 'wait' : 'pointer',
                    }}
                  >
                    {drafting ? <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} /> : <Bot size={12} />}
                    {drafting ? 'Rédaction…' : 'Proposer un brouillon'}
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <textarea
                    ref={textareaRef}
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendReply();
                      }
                    }}
                    placeholder="Répondez à ce commentaire..."
                    rows={2}
                    style={{
                      flex: 1,
                      background: 'var(--surface-raised)',
                      border: '1px solid var(--line-strong)',
                      borderRadius: 12,
                      padding: '10px 14px',
                      color: 'var(--text-primary)',
                      fontSize: 14,
                      resize: 'none',
                      outline: 'none',
                      fontFamily: 'inherit',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSendReply}
                    disabled={!replyText.trim() || sending}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      border: 'none',
                      background: replyText.trim() ? '#0a84ff' : 'rgba(255,255,255,0.08)',
                      color: replyText.trim() ? '#fff' : '#73747a',
                      cursor: replyText.trim() ? 'pointer' : 'default',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {sending ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={18} />}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-tertiary)',
            gap: 12,
            padding: 24,
            textAlign: 'center',
          }}>
            <MessageSquare size={48} style={{ opacity: 0.3 }} />
            <div style={{ fontSize: 15, fontWeight: 500 }}>Sélectionnez un commentaire</div>
            <div style={{ fontSize: 13 }}>pour voir le détail et répondre</div>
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
        type="comments"
        initialPrompt={activePage?.commentsPrompt}
        onSavePrompt={async (newPrompt) => {
          await updateCommentPagePrompt(activePage.externalPageId, newPrompt);
          setPages(prev => prev.map(p => p.id === activePage.id ? { ...p, commentsPrompt: newPrompt } : p));
          setActivePage(prev => ({ ...prev, commentsPrompt: newPrompt }));
        }}
        onTestPrompt={async (testComment, prompt, options) => {
          return await testCommentPagePrompt(activePage.externalPageId, testComment, prompt, options);
        }}
      />
    </div>
  );
}
