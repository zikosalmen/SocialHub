import { useState } from 'react';
import { Link, useLocation, Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, MessageSquare, Package, Tv2,
  FileText, User, LogOut, Zap, Menu, X,
} from 'lucide-react';

const navItems = [
  { to: '/dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { to: '/keys', label: 'Connexions', icon: Zap },
  { to: '/inbox', label: 'Messages', icon: MessageSquare },
  { to: '/catalogue', label: 'Produits', icon: Package },
  { to: '/pages', label: 'Réseaux sociaux', icon: Tv2 },
  { to: '/content', label: 'Publications', icon: FileText },
  { to: '/profile', label: 'Mon espace', icon: User },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="app-shell">
      <button
        className="mobile-menu-button"
        type="button"
        aria-label={mobileNavOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
        aria-expanded={mobileNavOpen}
        onClick={() => setMobileNavOpen(open => !open)}
      >
        {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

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
            <strong>PagePilot</strong>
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
