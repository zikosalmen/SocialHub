import { useState, useEffect } from 'react';
import { getProfile, updateProfile } from '../api/profileApi';
import { User, Save, CheckCircle2, AlertCircle, Shield, Building, Globe } from 'lucide-react';
import ModernSelect from '../components/ModernSelect';

const LANGUAGE_OPTIONS = [
  { value: 'fr', label: '🇫🇷 Français (fr)' },
  { value: 'en', label: '🇬🇧 English (en)' },
  { value: 'ar', label: '🇹🇳 العربية (ar)' },
];

export default function ProfilePage() {
  const [profile, setProfile] = useState({ tenantId: '', displayName: '', defaultLanguage: 'fr' });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const xml = await getProfile();
      const parser = new DOMParser();
      const doc = parser.parseFromString(xml, 'application/xml');
      setProfile({
        tenantId: doc.querySelector('tenantId')?.textContent || '',
        displayName: doc.querySelector('displayName')?.textContent || '',
        defaultLanguage: doc.querySelector('defaultLanguage')?.textContent || 'fr',
      });
    } catch (err) {
      console.warn('Could not load profile:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await updateProfile({
        displayName: profile.displayName,
        defaultLanguage: profile.defaultLanguage,
      });
      setStatus({ type: 'success', message: 'Profil tenant mis à jour avec succès via PUT /api/profile (XML)' });
    } catch (err) {
      setStatus({ type: 'error', message: 'Erreur lors de la mise à jour du profil' });
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    borderRadius: '10px',
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    color: '#f8fafc',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box',
  };

  const cardStyle = {
    background: 'rgba(15, 23, 42, 0.75)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: '14px',
    padding: '28px',
    maxWidth: '680px',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
  };

  return (
    <div>
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ color: '#f8fafc', fontSize: '24px', fontWeight: 800, margin: 0 }}>Profil du Tenant & Espace Client</h1>
        <p style={{ color: '#64748b', fontSize: '13px', marginTop: '4px' }}>
          Endpoints REST <code style={{ color: '#38bdf8' }}>GET & PUT /api/profile</code> (Content-Type: <code style={{ color: '#34d399' }}>application/xml</code>) · Isolation Multi-Tenant
        </p>
      </div>

      <div style={cardStyle}>
        {/* Header Tenant Info */}
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '28px', paddingBottom: '20px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #38bdf8, #818cf8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 24px rgba(56, 189, 248, 0.4)',
          }}>
            <Building size={28} color="#070a12" />
          </div>
          <div>
            <div style={{ color: '#f8fafc', fontWeight: 800, fontSize: '18px' }}>
              {profile.displayName || 'Espace Client'}
            </div>
            <div style={{ color: '#64748b', fontSize: '12px', fontFamily: 'monospace', marginTop: '4px' }}>
              Tenant ID : <span style={{ color: '#38bdf8' }}>{profile.tenantId || 'Chargement...'}</span>
            </div>
          </div>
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

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <label style={{ color: '#cbd5e1', fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Nom d'Affichage du Tenant
            </label>
            <input
              type="text"
              value={profile.displayName}
              onChange={e => setProfile(p => ({ ...p, displayName: e.target.value }))}
              style={inputStyle}
              placeholder="Ex: Boulangerie Al Amal"
              required
            />
          </div>

          <div>
            <label style={{ color: '#cbd5e1', fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Langue par Défaut de la Marque
            </label>
            <ModernSelect
              value={profile.defaultLanguage}
              onChange={val => setProfile(p => ({ ...p, defaultLanguage: val }))}
              options={LANGUAGE_OPTIONS}
              width="100%"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '10px' }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: '12px 24px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #38bdf8, #818cf8)',
                border: 'none',
                color: '#070a12',
                fontWeight: 700,
                fontSize: '13px',
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 16px rgba(56, 189, 248, 0.3)',
              }}
            >
              <Save size={16} />
              {saving ? 'Sauvegarde XML en cours...' : 'Enregistrer les Modifications (PUT XML)'}
            </button>
          </div>
        </form>

        <div style={{
          marginTop: '28px',
          padding: '16px',
          borderRadius: '10px',
          background: 'rgba(56, 189, 248, 0.06)',
          border: '1px solid rgba(56, 189, 248, 0.15)',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
        }}>
          <Shield size={18} color="#38bdf8" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.5 }}>
            <strong style={{ color: '#38bdf8' }}>Principe d'Isolation Multi-Tenant :</strong> Toutes les requêtes (Catalogue, Messagerie, Pages, IA) sont strictement cloisonnées par votre identifiant de tenant authentifié par JWT.
          </div>
        </div>
      </div>
    </div>
  );
}

