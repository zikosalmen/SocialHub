import { useState, useEffect } from 'react';
import { getPages, disconnectPage } from '../api/pagesApi';
import { Tv2, Trash2, Plus, ExternalLink, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

export default function PagesPage() {
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    loadPages();
  }, []);

  const loadPages = async () => {
    setLoading(true);
    try {
      const xml = await getPages();
      const parser = new DOMParser();
      const doc = parser.parseFromString(xml, 'application/xml');
      const pageNodes = doc.querySelectorAll('page');
      const list = Array.from(pageNodes).map(node => ({
        id: node.querySelector('id')?.textContent || '',
        name: node.querySelector('name')?.textContent || '',
        connectedAt: node.querySelector('connectedAt')?.textContent || '',
        enabled: node.querySelector('enabled')?.textContent === 'true',
      }));
      setPages(list);
    } catch (err) {
      console.warn('Could not load pages:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async (pageId) => {
    if (!window.confirm('Voulez-vous vraiment déconnecter cette page Facebook ?')) return;
    try {
      await disconnectPage(pageId);
      setStatus({ type: 'success', message: 'La page Facebook a été déconnectée.' });
      await loadPages();
    } catch (err) {
      setStatus({ type: 'error', message: 'Erreur lors de la déconnexion de la page' });
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ color: '#f8fafc', fontSize: '24px', fontWeight: 800, margin: 0 }}>Réseaux sociaux</h1>
          <p style={{ color: '#64748b', fontSize: '13px', marginTop: '4px' }}>
            Gérez les pages Facebook reliées à votre espace.
          </p>
        </div>
        <button
          onClick={loadPages}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            color: '#94a3b8',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </div>

      {status && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '10px',
          marginBottom: '20px',
          background: status.type === 'success' ? 'rgba(52, 211, 153, 0.12)' : 'rgba(244, 63, 94, 0.12)',
          border: `1px solid ${status.type === 'success' ? 'rgba(52, 211, 153, 0.3)' : 'rgba(244, 63, 94, 0.3)'}`,
          color: status.type === 'success' ? '#34d399' : '#fb7185',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}>
          {status.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {status.message}
        </div>
      )}

      {/* Pages Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: '20px', marginBottom: '28px' }}>
        {pages.map(page => (
          <div key={page.id} style={{
            background: 'rgba(15, 23, 42, 0.75)',
            border: '1px solid rgba(52, 211, 153, 0.25)',
            borderRadius: '14px',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '16px',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
          }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: 'rgba(56, 189, 248, 0.15)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Tv2 size={22} color="#38bdf8" />
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <span style={{
                    fontSize: '10px',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: '20px',
                    background: 'rgba(52, 211, 153, 0.15)',
                    color: '#34d399',
                  }}>
                    Connectée
                  </span>
                </div>
              </div>

              <div style={{ color: '#f8fafc', fontWeight: 800, fontSize: '16px' }}>{page.name}</div>
              {page.connectedAt && (
                <div style={{ color: '#94a3b8', fontSize: '11px', marginTop: '6px' }}>
                  Connectée le : {new Date(page.connectedAt).toLocaleDateString()}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', paddingTop: '12px', borderTop: '1px solid rgba(255, 255, 255, 0.06)' }}>
              <button
                onClick={() => handleDisconnect(page.id)}
                style={{
                  flex: 1,
                  padding: '9px 14px',
                  borderRadius: '8px',
                  background: 'rgba(244, 63, 94, 0.1)',
                  border: '1px solid rgba(244, 63, 94, 0.25)',
                  color: '#fb7185',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Trash2 size={13} /> Déconnecter
              </button>
            </div>
          </div>
        ))}

        {/* Connect new Page Card */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.02)',
          border: '2px dashed rgba(255, 255, 255, 0.12)',
          borderRadius: '14px',
          padding: '32px 24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          textAlign: 'center',
        }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'rgba(56, 189, 248, 0.1)',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <ExternalLink size={20} color="#38bdf8" />
          </div>
          <div>
            <div style={{ color: '#f8fafc', fontWeight: 700, fontSize: '14px' }}>Connecter une Page Facebook</div>
            <div style={{ color: '#64748b', fontSize: '12px', marginTop: '4px' }}>
              Reliez votre page pour gérer vos publications et vos messages depuis SocialHub.
            </div>
          </div>
          <button
            onClick={() => window.open('http://localhost:8080/api/meta/oauth/start', '_blank')}
            style={{
              padding: '9px 18px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #38bdf8, #818cf8)',
              border: 'none',
              color: '#070a12',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginTop: '4px',
            }}
          >
            <Plus size={14} /> Connecter Facebook
          </button>
        </div>
      </div>
    </div>
  );
}

