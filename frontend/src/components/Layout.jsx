import { useState } from 'react';
import { Link, useLocation, Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  LayoutDashboard, MessageSquare, Package,
  FileText, User, LogOut, Zap, Menu, X, MessageCircle, Calendar,
  Sun, Moon,
} from 'lucide-react';

const navItems = [
  { to: '/dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { to: '/keys', label: 'Connexions', icon: Zap },
  { to: '/inbox', label: 'Messages', icon: MessageSquare },
  { to: '/comments', label: 'Commentaires', icon: MessageCircle },
  { to: '/autoposts', label: 'Publications auto', icon: Calendar },
  { to: '/catalogue', label: 'Produits', icon: Package },
  { to: '/content', label: 'Publications', icon: FileText },
  { to: '/profile', label: 'Mon espace', icon: User },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="app-shell">
      <header className="mobile-topbar">
        <button
          className="mobile-menu-button"
          type="button"
          aria-label={mobileNavOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(open => !open)}
        >
          {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
        </button>

        <Link className="mobile-topbar-brand" to="/dashboard" onClick={() => setMobileNavOpen(false)}>
          <span className="brand-mark" style={{ width: 30, height: 30, flex: '0 0 30px', borderRadius: 10 }}>
            <Zap size={14} fill="currentColor" />
          </span>
          <span>SocialHub</span>
        </Link>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Passer au mode clair' : 'Passer au mode sombre'}
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            border: '1px solid var(--line)',
            background: 'var(--surface-raised)',
            color: 'var(--text-secondary)',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
          }}
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </header>

      {mobileNavOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Fermer le menu"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside className={`app-sidebar${mobileNavOpen ? ' is-open' : ''}`}>
        <Link className="brand-lockup" to="/dashboard" onClick={() => setMobileNavOpen(false)}>
          <span className="brand-mark"><Zap size={18} fill="currentColor" /></span>
          <span className="brand-copy">
            <strong>SocialHub</strong>
            <small>Votre activité, simplement</small>
          </span>
        </Link>

        <nav className="app-navigation" aria-label="Navigation principale">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = to === '/dashboard'
              ? pathname === to
              : pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`nav-link${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="theme-toggle-button"
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Passer au mode clair' : 'Passer au mode sombre'}
            title={isDark ? 'Passer au mode clair' : 'Passer au mode sombre'}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
            <span>{isDark ? 'Mode clair' : 'Mode sombre'}</span>
            <span className="theme-toggle-indicator" aria-hidden="true" />
          </button>

          <button className="logout-button" type="button" onClick={logout}>
            <LogOut size={17} />
            <span>Se déconnecter</span>
          </button>
        </div>
      </aside>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
