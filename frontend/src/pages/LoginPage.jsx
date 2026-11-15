import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Zap, Lock, Mail, ArrowRight, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: 'admin@pagepilot.tn', password: 'Password123!' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(form);
      navigate('/dashboard');
    } catch {
      setError('Connexion impossible. Vérifiez vos informations et réessayez.');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '12px 14px 12px 40px',
    borderRadius: '10px',
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    color: '#f8fafc',
    fontSize: '14px',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border-color 0.2s',
  };

  return (
    <div className="login-page" style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.15) 0%, transparent 60%), #070a12',
      padding: '20px',
    }}>
      <div className="login-card" style={{
        width: '100%',
        maxWidth: '420px',
        padding: '36px',
        background: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: '16px',
        boxShadow: '0 24px 64px rgba(0, 0, 0, 0.6)',
      }}>
        {/* Logo and Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{
            width: '48px',
            height: '48px',
            margin: '0 auto 16px',
            background: 'linear-gradient(135deg, #38bdf8, #818cf8)',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 24px rgba(56, 189, 248, 0.5)',
          }}>
            <Zap size={24} color="#070a12" strokeWidth={3} />
          </div>
          <h1 style={{ color: '#f8fafc', fontSize: '22px', fontWeight: 800, margin: 0 }}>PagePilot</h1>
          <p style={{ color: '#94a3b8', fontSize: '12px', marginTop: '6px' }}>
            Votre activité, simplement.
          </p>
        </div>

        {error && (
          <div style={{
            padding: '12px 14px',
            borderRadius: '8px',
            marginBottom: '20px',
            background: 'rgba(244, 63, 94, 0.12)',
            border: '1px solid rgba(244, 63, 94, 0.3)',
            color: '#fb7185',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}>
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <label style={{ color: '#cbd5e1', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
              Adresse e-mail
            </label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} color="#64748b" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                style={inputStyle}
                placeholder="admin@pagepilot.tn"
                required
              />
            </div>
          </div>

          <div>
            <label style={{ color: '#cbd5e1', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
              Mot de passe
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} color="#64748b" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                style={inputStyle}
                placeholder="••••••••"
                required
              />
            </div>
          </div>

          <button
            className="login-submit"
            type="submit"
            disabled={loading}
            style={{
              padding: '12px',
              borderRadius: '10px',
              marginTop: '8px',
              background: loading ? '#334155' : 'linear-gradient(135deg, #38bdf8, #818cf8)',
              border: 'none',
              color: '#070a12',
              fontWeight: 700,
              fontSize: '14px',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 4px 20px rgba(56, 189, 248, 0.3)',
              transition: 'transform 0.15s, opacity 0.15s',
            }}
          >
            {loading ? 'Connexion en cours...' : 'Se connecter'}
            {!loading && <ArrowRight size={16} />}
          </button>
        </form>

        <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button
            className="login-demo"
            type="button"
            onClick={async () => {
              setLoading(true);
              setError('');
              try {
                // 1. Fetch CSRF
                const csrfRes = await fetch('/api/auth/csrf');
                const csrfData = await csrfRes.json();
                const csrfToken = csrfData.token;
                sessionStorage.setItem('csrfToken', csrfToken);

                // 2. Register demo user
                const demoEmail = `demo-${Date.now()}@pagepilot.tn`;
                const demoPwd = 'Password123!456';
                const regRes = await fetch('/api/auth/register', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken },
                  body: JSON.stringify({
                    firstName: 'Démo',
                    lastName: 'Manager',
                    email: demoEmail,
                    phone: '+21699000111',
                    password: demoPwd,
                    tenantName: 'Boulangerie Al Amal'
                  })
                });

                // 3. Get verification link from dev mailbox
                const mailRes = await fetch(`/api/dev/mailbox/${encodeURIComponent(demoEmail)}`);
                const mailData = await mailRes.json();
                const tokenMatch = mailData.link.match(/token=([A-Za-z0-9_-]+)/);
                if (tokenMatch) {
                  // 4. Verify email
                  await fetch('/api/auth/verify-email', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken },
                    body: JSON.stringify({ token: tokenMatch[1] })
                  });
                }

                // 5. Login
                await login({ email: demoEmail, password: demoPwd });
                navigate('/dashboard');
              } catch {
                setError('La création de votre accès d’essai a échoué. Réessayez dans un instant.');
              } finally {
                setLoading(false);
              }
            }}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              background: 'rgba(56, 189, 248, 0.15)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              color: '#38bdf8',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <Zap size={14} /> Essayer PagePilot
          </button>
          <span style={{ fontSize: '11px', color: '#64748b' }}>
            Créez un accès temporaire et découvrez l’espace.
          </span>
        </div>
      </div>
    </div>
  );
}
