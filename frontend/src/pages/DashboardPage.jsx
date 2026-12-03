import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight, FileText, MessageSquare, Package,
  RefreshCw, Zap, MessageCircle, Calendar,
} from 'lucide-react';
import { getCatalogue } from '../api/catalogueApi';
import { getInboxPages } from '../api/inboxApi';
import { getCommentPages } from '../api/commentsApi';
import { getAutopostPages } from '../api/autopostsApi';

function SummaryCard({ icon: Icon, label, value, sub, href, action, color = '#0a84ff' }) {
  return (
    <Link
      to={href}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: '22px 24px',
        background: 'var(--card-bg)',
        border: '1px solid var(--card-border)',
        borderRadius: 18,
        textDecoration: 'none',
        transition: 'all 0.18s ease',
        cursor: 'pointer',
        boxShadow: 'var(--shadow-card)',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = color;
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = 'var(--card-border)';
        e.currentTarget.style.transform = 'none';
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          background: `${color}18`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Icon size={20} color={color} />
        </div>
        <ArrowUpRight size={16} color="var(--text-tertiary)" />
      </div>
      <div>
        <div style={{ fontSize: 30, fontWeight: 750, color: 'var(--text-primary)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: color, marginTop: 4, fontWeight: 600 }}>{sub}</div>}
      </div>
      <div style={{ fontSize: 12, color: color, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, marginTop: 'auto' }}>
        {action} <ArrowUpRight size={12} />
      </div>
    </Link>
  );
}

function QuickAction({ icon: Icon, title, description, href, color = '#0a84ff' }) {
  return (
    <Link
      to={href}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '16px 18px',
        background: 'var(--card-bg)',
        border: '1px solid var(--card-border)',
        borderRadius: 16,
        textDecoration: 'none',
        transition: 'all 0.18s ease',
        boxShadow: 'var(--shadow-card)',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = color;
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = 'var(--card-border)';
        e.currentTarget.style.transform = 'none';
      }}
    >
      <div style={{
        width: 42,
        height: 42,
        borderRadius: 13,
        background: `${color}18`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}>
        <Icon size={20} color={color} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--text-primary)' }}>{title}</div>
        <div style={{
          fontSize: 12,
          color: 'var(--text-secondary)',
          marginTop: 2,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {description}
        </div>
      </div>
      <ArrowUpRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
    </Link>
  );
}

function StatBadge({ label, value, active }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '8px 14px',
      background: active ? 'rgba(48,209,88,0.1)' : 'var(--card-bg)',
      border: `1px solid ${active ? 'rgba(48,209,88,0.28)' : 'var(--card-border)'}`,
      borderRadius: 10,
      boxShadow: 'var(--shadow-card)',
    }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: active ? 'var(--positive)' : 'var(--text-tertiary)', flexShrink: 0 }} />
      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 700, color: active ? 'var(--positive)' : 'var(--text-primary)', marginLeft: 'auto' }}>
        {value}
      </span>
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState({
    products: '—',
    messages: '—',
    unreadMessages: 0,
    comments: '—',
    unreadComments: 0,
    autopostsEnabled: false,
    autopostsPerDay: 0,
  });
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    const [catRes, inboxRes, commentsRes, autoRes] = await Promise.allSettled([
      getCatalogue(),
      getInboxPages(),
      getCommentPages(),
      getAutopostPages(),
    ]);

    let products = '—';
    if (catRes.status === 'fulfilled') {
      try {
        const doc = new DOMParser().parseFromString(catRes.value, 'application/xml');
        products = doc.querySelectorAll('product').length;
      } catch {
        products = 0;
      }
    }

    let messages = '—';
    let unreadMessages = 0;
    if (inboxRes.status === 'fulfilled') {
      const pages = inboxRes.value || [];
      messages = pages.reduce((s, p) => s + (p.conversationCount || 0), 0);
      unreadMessages = pages.reduce((s, p) => s + (p.unreadCount || 0), 0);
    }

    let comments = '—';
    let unreadComments = 0;
    if (commentsRes.status === 'fulfilled') {
      const pages = commentsRes.value || [];
      comments = pages.reduce((s, p) => s + (p.commentCount || 0), 0);
      unreadComments = pages.reduce((s, p) => s + (p.unreadCount || 0), 0);
    }

    let autopostsEnabled = false;
    let autopostsPerDay = 0;
    if (autoRes.status === 'fulfilled') {
      const pages = autoRes.value || [];
      autopostsEnabled = pages.some(p => p.isEnabled);
      autopostsPerDay = pages.reduce((s, p) => s + (p.isEnabled ? p.postsPerDay : 0), 0);
    }

    setData({
      products,
      messages,
      unreadMessages,
      comments,
      unreadComments,
      autopostsEnabled,
      autopostsPerDay,
    });
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';

  return (
    <div style={{ padding: 'clamp(24px, 3vw, 40px)', width: '100%', boxSizing: 'border-box' }}>

      {/* Welcome */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ fontSize: 26, fontWeight: 750, color: 'var(--text-primary)', marginBottom: 6 }}>
          {greeting} 👋
        </div>
        <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Voici un résumé de votre activité aujourd’hui.
        </div>
      </div>

      {/* Live status bar */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 28, alignItems: 'center' }}>
        <StatBadge label="Messages non lus" value={data.unreadMessages || 0} active={data.unreadMessages > 0} />
        <StatBadge label="Commentaires en attente" value={data.unreadComments || 0} active={data.unreadComments > 0} />
        <StatBadge
          label="Publications auto"
          value={data.autopostsEnabled ? `${data.autopostsPerDay}/jour` : 'Désactivées'}
          active={data.autopostsEnabled}
        />
        <div style={{ marginLeft: 'auto' }}>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: 10,
              color: 'var(--text-secondary)',
              fontSize: 12,
              fontWeight: 600,
              cursor: loading ? 'wait' : 'pointer',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            Actualiser
          </button>
        </div>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>

      {/* Summary cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))',
        gap: 16,
        marginBottom: 36,
      }}>
        <SummaryCard
          icon={MessageSquare}
          label="Conversations clients"
          value={loading ? '—' : data.messages}
          sub={data.unreadMessages > 0 ? `${data.unreadMessages} non lu${data.unreadMessages > 1 ? 's' : ''}` : null}
          href="/inbox"
          action="Ouvrir la boîte"
          color="#0a84ff"
        />
        <SummaryCard
          icon={MessageCircle}
          label="Commentaires"
          value={loading ? '—' : data.comments}
          sub={data.unreadComments > 0 ? `${data.unreadComments} sans réponse` : null}
          href="/comments"
          action="Voir les commentaires"
          color="#ff9f0a"
        />
        <SummaryCard
          icon={Calendar}
          label="Publications auto"
          value={loading ? '—' : (data.autopostsEnabled ? `${data.autopostsPerDay}/j` : 'OFF')}
          sub={data.autopostsEnabled ? 'Planification active' : 'Cliquez pour configurer'}
          href="/autoposts"
          action="Configurer"
          color="#30d158"
        />
        <SummaryCard
          icon={Package}
          label="Produits"
          value={loading ? '—' : data.products}
          href="/catalogue"
          action="Voir le catalogue"
          color="#bf5af2"
        />
      </div>

      {/* Quick actions */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>
          Accès rapide
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 14 }}>
          <QuickAction
            icon={MessageSquare}
            title="Messages clients"
            description="Répondre aux demandes en attente"
            href="/inbox"
            color="#0a84ff"
          />
          <QuickAction
            icon={MessageCircle}
            title="Commentaires Facebook"
            description="Modérer et répondre aux commentaires"
            href="/comments"
            color="#ff9f0a"
          />
          <QuickAction
            icon={Calendar}
            title="Publications automatiques"
            description="Configurer vos publications programmées"
            href="/autoposts"
            color="#30d158"
          />
          <QuickAction
            icon={FileText}
            title="Créer une publication"
            description="Rédiger un nouveau post pour vos clients"
            href="/content"
            color="#bf5af2"
          />
          <QuickAction
            icon={Package}
            title="Catalogue produits"
            description="Ajouter ou mettre à jour vos produits"
            href="/catalogue"
            color="#ff6b35"
          />
          <QuickAction
            icon={Zap}
            title="Connexions"
            description="Gérer vos clés d’accès et vos pages"
            href="/keys"
            color="#ffd60a"
          />
        </div>
      </div>

    </div>
  );
}
