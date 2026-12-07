import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Archive, Info, Coffee, Shield, Activity, Heart, Rss, X, Layers } from 'lucide-react';
import ThemeToggle from '../ui/ThemeToggle';
import LanguageToggle from '../ui/LanguageToggle';
import { useFavorites } from '../../hooks/useFavorites';
import { useLanguage } from '../../contexts/LanguageContext';

export default function Sidebar({ onClose }) {
  const { favoritesCount } = useFavorites();
  const { t } = useLanguage();

  const navigation = [
    { name: t('nav.dashboard'), href: '/dashboard', icon: LayoutDashboard },
    { name: t('nav.threatPulse'), href: '/pulse', icon: Activity },
    { name: t('nav.favorites'), href: '/favorites', icon: Heart },
    { name: t('nav.archive'), href: '/archive', icon: Archive },
    { name: t('nav.platforms'), href: '/platforms', icon: Layers },
    { name: t('nav.buyMeCoffee'), href: 'https://ko-fi.com/leopark', icon: Coffee, external: true },
    { name: 'RSS Feed', href: '/feed.xml', icon: Rss, external: true },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="px-6 pt-7 pb-6">
        <div className="flex items-center justify-between">
          <NavLink to="/dashboard" className="flex items-center gap-3">
            <div className="p-2 rounded-lg" style={{ background: 'linear-gradient(135deg, #ec4899, #06b6d4)' }}>
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">Intelleo</h1>
              <p className="text-xs text-[var(--text-muted)]">{t('sidebar.securityIntelligence')}</p>
            </div>
          </NavLink>
          {onClose && (
            <button
              onClick={onClose}
              className="lg:hidden p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-2 overflow-y-auto">
        <ul className="space-y-0.5">
          {navigation.map((item) => (
            <li key={item.name}>
              {item.external ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 px-3 py-2.5 rounded-full text-sm transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]"
                >
                  <item.icon className="w-5 h-5" />
                  <span className="font-medium flex-1">{item.name}</span>
                </a>
              ) : (
                <NavLink
                  to={item.href}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-full text-sm transition-colors ${
                      isActive
                        ? 'bg-[var(--bg-card-hover)] text-[var(--text-primary)] border border-[var(--border-default)]'
                        : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon className={`w-[18px] h-[18px] ${isActive ? 'text-[var(--accent)]' : ''}`} />
                      <span className="font-medium flex-1">{item.name}</span>
                      {item.href === '/favorites' && favoritesCount > 0 && (
                        <span className="px-2 py-0.5 text-xs font-medium bg-[var(--bg-card-hover)] text-[var(--text-secondary)] rounded-full">
                          {favoritesCount}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {/* Bottom section */}
      <div className="p-4 border-t border-[var(--glass-border)] space-y-3">
        {/* Theme Toggle */}
        <div className="flex items-center justify-between px-2">
          <span className="text-sm text-[var(--text-muted)]">{t('sidebar.theme')}</span>
          <ThemeToggle />
        </div>

        {/* Language Toggle */}
        <div className="flex items-center justify-between px-2">
          <span className="text-sm text-[var(--text-muted)]">{t('sidebar.language')}</span>
          <LanguageToggle />
        </div>

        {/* About Link */}
        <NavLink
          to="/about"
          onClick={onClose}
          className={({ isActive }) =>
            `flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-full border transition-colors ${
              isActive
                ? 'bg-[var(--bg-card-hover)] text-[var(--text-primary)] border-[var(--border-default)]'
                : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
            }`
          }
        >
          <Info className="w-4 h-4" />
          <span className="text-sm font-medium">{t('nav.about')}</span>
        </NavLink>
      </div>
    </div>
  );
}
