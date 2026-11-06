import { Link, useLocation, Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  LayoutDashboard, MessageSquare, Package, Tv2, 
  FileText, User, LogOut, Zap, KeyRound
} from 'lucide-react';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/keys', label: 'Clés API & Guide', icon: KeyRound },
  { to: '/inbox', label: 'Messagerie IA', icon: MessageSquare },
  { to: '/catalogue', label: 'Catalogue XML', icon: Package },
  { to: '/pages', label: 'Pages Facebook', icon: Tv2 },
  { to: '/content', label: 'Générateur Post', icon: FileText },
  { to: '/profile', label: 'Profil Tenant', icon: User },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#0a0e17' }}>
      {/* Sidebar */}
      <aside style={{
        width: '240px', flexShrink: 0,
        background: 'linear-gradient(180deg, #0f172a 0%, #070a12 100%)',
        borderRight: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', flexDirection: 'column',
        padding: '24px 0'
      }}>
        {/* Brand */}
        <div style={{ padding: '0 20px 24px', borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '36px', height: '36px',
              background: 'linear-gradient(135deg, #38bdf8, #818cf8)',
              borderRadius: '10px', display: 'flex', alignItems: 'center',
              justifyContent: 'center', boxShadow: '0 0 20px rgba(56,189,248,0.4)'
            }}>
              <Zap size={18} color="#070a12" strokeWidth={3} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '15px', color: '#f8fafc', letterSpacing: '0.5px' }}>PagePilot</div>
              <div style={{ fontSize: '10px', color: '#38bdf8', fontWeight: 600 }}>SOA · REST · XML</div>
            </div>
          </div>
        </div>

        {/* Navigation items */}
        <nav style={{ flex: 1, padding: '0 12px' }}>
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = pathname.startsWith(to);
            return (
              <Link key={to} to={to} style={{
                display: 'flex', alignItems: 'center', gap: '12px',
                padding: '10px 14px', borderRadius: '8px', marginBottom: '4px',
                textDecoration: 'none', fontSize: '13px', fontWeight: active ? 600 : 500,
                color: active ? '#38bdf8' : '#94a3b8',
                background: active ? 'rgba(56,189,248,0.12)' : 'transparent',
                border: active ? '1px solid rgba(56,189,248,0.25)' : '1px solid transparent',
                transition: 'all 0.15s ease'
              }}>
                <Icon size={16} color={active ? '#38bdf8' : '#64748b'} />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* User logout section */}
        <div style={{ padding: '16px 16px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <button onClick={logout} style={{
            display: 'flex', alignItems: 'center', gap: '10px',
            width: '100%', padding: '10px 14px', borderRadius: '8px',
            background: 'rgba(244,63,94,0.08)', border: '1px solid rgba(244,63,94,0.2)',
            color: '#fb7185', fontSize: '13px', fontWeight: 600, cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}>
            <LogOut size={16} />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main style={{ flex: 1, overflow: 'auto', padding: '32px 40px', background: '#070a12' }}>
        <Outlet />
      </main>
    </div>
  );
}

