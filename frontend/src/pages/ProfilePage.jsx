import { useState, useEffect } from 'react';
import { getProfile, updateProfile } from '../api/profileApi';
import { Save, CheckCircle2, AlertCircle, Shield, Building } from 'lucide-react';
import ModernSelect from '../components/ModernSelect';

const LANGUAGE_OPTIONS = [
  { value: 'fr', label: '🇫🇷 Français' },
  { value: 'en', label: '🇬🇧 English' },
  { value: 'ar', label: '🇹🇳 العربية' },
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
      setStatus({ type: 'success', message: 'Vos informations ont été mises à jour.' });
    } catch {
      setStatus({ type: 'error', message: 'Erreur lors de la mise à jour du profil' });
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    borderRadius: '10px',
    background: 'var(--input-bg)',
    border: '1px solid var(--input-border)',
    color: 'var(--text-primary)',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box',
  };

  const cardStyle = {
    background: 'var(--card-bg)',
    border: '1px solid var(--card-border)',
    borderRadius: '16px',
    padding: 'clamp(16px, 3vw, 28px)',
    width: '100%',
    maxWidth: '780px',
    boxShadow: 'var(--shadow-card)',
  };

  return (
    <div style={{ width: '100%', padding: 'clamp(14px, 2.5vw, 40px)', boxSizing: 'border-box' }}>
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ color: 'var(--text-primary)', fontSize: '26px', fontWeight: 800, margin: 0 }}>Mon espace</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px' }}>
          Gérez le nom de votre activité et la langue de vos échanges.
        </p>
      </div>

      <div style={cardStyle}>
        {/* Header Tenant Info */}
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '28px', paddingBottom: '20px', borderBottom: '1px solid var(--card-border)' }}>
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
            <div style={{ color: 'var(--text-primary)', fontWeight: 800, fontSize: '18px' }}>
              {profile.displayName || 'Espace Client'}
            </div>
            <div style={{ color: '#64748b', fontSize: '12px', fontFamily: 'monospace', marginTop: '4px' }}>
              Vos informations SocialHub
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
            <label style={{ color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Nom de votre activité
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
            <label style={{ color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Langue préférée
            </label>
            <ModernSelect
              value={profile.defaultLanguage}
              onChange={val => setProfile(p => ({ ...p, defaultLanguage: val }))}
              options={LANGUAGE_OPTIONS}
              width="100%"
              ariaLabel="Langue préférée"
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
              {saving ? 'Enregistrement…' : 'Enregistrer'}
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
            <strong style={{ color: '#38bdf8' }}>Votre espace reste privé.</strong> Seules les personnes autorisées peuvent accéder aux informations de votre activité.
          </div>
        </div>
      </div>
    </div>
  );
}

