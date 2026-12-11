import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  ShieldCheck,
  Activity,
  User,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  ListTodo,
  FolderKanban,
  Compass,
  LifeBuoy,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { prefetchRoute } from '../lib/routePrefetch';
import { useTheme } from '../hooks/useTheme';
import { useLanguage } from '../hooks/useLanguage';
import { Logo } from './Logo';
import { ContactSupportModal } from './ContactSupportModal';
import { LanguageSelector } from './LanguageSelector';
import type { TranslationKey } from '../i18n/translations';

const WORKSPACE_NAV: Array<{ nameKey: TranslationKey; path: string; icon: typeof LayoutDashboard }> = [
  { nameKey: 'nav.dashboard', path: '/dashboard', icon: LayoutDashboard },
  { nameKey: 'nav.opportunities', path: '/opportunities', icon: Compass },
  { nameKey: 'nav.applications', path: '/applications', icon: FolderKanban },
  { nameKey: 'nav.tasks', path: '/tasks', icon: ListTodo },
];

const RECORDS_NAV: Array<{ nameKey: TranslationKey; path: string; icon: typeof LayoutDashboard }> = [
  { nameKey: 'nav.documentVault', path: '/vault', icon: ShieldCheck },
  { nameKey: 'nav.auditLog', path: '/audit', icon: Activity },
  { nameKey: 'nav.profile', path: '/profile', icon: User },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, userProfile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  const displayName =
    userProfile?.displayName ||
    user?.displayName ||
    (user?.email ? user.email.split('@')[0] : t('common.citizen'));
  const avatarInitial = (userProfile?.displayName || user?.email || 'U')
    .charAt(0)
    .toUpperCase();

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/');
    } catch (error) {
      console.error('Failed to sign out', error);
    }
  };

  const renderNavButton = (
    item: { nameKey: TranslationKey; path: string; icon: typeof LayoutDashboard },
    mobile = false
  ) => {
    const isActive = location.pathname === item.path;
    const Icon = item.icon;
    return (
      <button
        key={item.path}
        type="button"
        onClick={() => {
          navigate(item.path);
          if (mobile) setMobileMenuOpen(false);
        }}
        onMouseEnter={() => prefetchRoute(item.path)}
        onFocus={() => prefetchRoute(item.path)}
        className={cn(
          'relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors text-left w-full cursor-pointer',
          mobile && 'min-h-[44px]',
          isActive
            ? 'bg-[#FAF9F6] dark:bg-[#161F33] text-[#047857] dark:text-[#10B981] font-semibold border border-[#E5E7EB] dark:border-white/[0.08]'
            : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33]/60 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] border border-transparent'
        )}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#047857] dark:bg-[#10B981]"
          />
        )}
        <Icon
          className={cn(
            'w-4 h-4 shrink-0 transition-colors',
            isActive
              ? 'text-[#047857] dark:text-[#10B981]'
              : 'text-[#475569] dark:text-[#94A3B8]'
          )}
        />
        <span className="truncate leading-normal">{t(item.nameKey)}</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#FAF9F6] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col lg:flex-row font-sans">
      {/* MOBILE / TABLET HEADER */}
      <header className="lg:hidden sticky top-0 z-40 h-14 px-4 flex items-center justify-between border-b border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF]/95 dark:bg-[#111827]/95 backdrop-blur-md shrink-0">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FAF9F6] dark:bg-[#090D16] p-1 flex items-center justify-center">
            <Logo className="w-full h-full" />
          </div>
          <span className="font-display font-bold text-[15px] tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            BenefitBridge
          </span>
        </button>

        <div className="flex items-center gap-2">
          <LanguageSelector compact align="right" />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#090D16] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* MOBILE NAV OVERLAY */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.16 }}
            className="lg:hidden fixed inset-x-0 top-14 bottom-0 z-40 bg-[#0F172A]/25 dark:bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="bg-[#FFFFFF] dark:bg-[#111827] p-4 border-b border-[#E5E7EB] dark:border-white/[0.08] flex flex-col gap-1 max-h-[calc(100vh-3.5rem)] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] px-3 pt-1 pb-1.5">
                {t('nav.workspace')}
              </p>
              {WORKSPACE_NAV.map((item) => renderNavButton(item, true))}

              <p className="font-mono text-[10px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] px-3 pt-3 pb-1.5">
                {t('nav.recordsAndAccount')}
              </p>
              {RECORDS_NAV.map((item) => renderNavButton(item, true))}

              <div className="h-px bg-[#E5E7EB] dark:bg-white/[0.08] my-2" />

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSupportOpen(true);
                }}
                className="min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33]/60 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors text-left w-full cursor-pointer"
              >
                <LifeBuoy className="w-4 h-4 shrink-0" />
                {t('nav.contactSupport')}
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors text-left w-full cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {t('nav.signOut')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DESKTOP FIXED RAIL SIDEBAR (248px) */}
      <aside className="hidden lg:flex w-[248px] flex-col bg-[#FFFFFF] dark:bg-[#111827] border-r border-[#E5E7EB] dark:border-white/[0.08] h-screen shrink-0">
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center border-b border-[#E5E7EB] dark:border-white/[0.08] shrink-0">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-lg border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FAF9F6] dark:bg-[#090D16] p-1 flex items-center justify-center group-hover:border-[#047857]/40 dark:group-hover:border-[#10B981]/40 transition-colors">
              <Logo className="w-full h-full" />
            </div>
            <span className="font-display text-[16px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              BenefitBridge
            </span>
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav aria-label="Sidebar navigation" className="flex-1 px-3 py-4 overflow-y-auto space-y-5">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] px-3 mb-1.5">
              {t('nav.workspace')}
            </p>
            <div className="space-y-1">
              {WORKSPACE_NAV.map((item) => renderNavButton(item))}
            </div>
          </div>

          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] px-3 mb-1.5">
              {t('nav.recordsAndAccount')}
            </p>
            <div className="space-y-1">
              {RECORDS_NAV.map((item) => renderNavButton(item))}
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors text-left w-full cursor-pointer text-[#475569] dark:text-[#94A3B8] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33]/60 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] border border-transparent"
              >
                <LifeBuoy className="w-4 h-4 shrink-0 text-[#475569] dark:text-[#94A3B8]" />
                <span className="truncate leading-normal">{t('nav.contactSupport')}</span>
              </button>
            </div>
          </div>
        </nav>

        {/* Compact User Footer */}
        <div className="p-3 border-t border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6]/70 dark:bg-[#090D16]/50 shrink-0">
          <div className="flex items-center gap-2.5 px-1.5 py-1.5 mb-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#047857]/10 dark:bg-[#10B981]/15 border border-[#047857]/20 dark:border-[#10B981]/30 flex items-center justify-center text-xs font-bold text-[#047857] dark:text-[#10B981] shrink-0">
              {avatarInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                {user?.email}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
                className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#FFFFFF] dark:bg-[#111827] border border-[#E5E7EB] dark:border-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('common.light')}</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('common.dark')}</span>
                  </>
                )}
              </button>

              <LanguageSelector placement="up" align="right" fullWidth />
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-500/30 bg-[#FFFFFF] dark:bg-[#111827] border border-[#E5E7EB] dark:border-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('nav.signOut')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT VIEWPORT */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto pb-20 lg:pb-0">
        <div className="flex-1 min-h-0 p-4 sm:p-6 lg:p-6 w-full max-w-[1440px] mx-auto flex flex-col">
          {children}
        </div>
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR (1-TAP ACCESS) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF]/95 dark:bg-[#111827]/95 backdrop-blur-md px-1 py-1 grid grid-cols-6 gap-0.5"
      >
        {[
          WORKSPACE_NAV[0], // Dashboard
          WORKSPACE_NAV[1], // Opportunities
          RECORDS_NAV[0],   // Document Vault
          WORKSPACE_NAV[2], // Applications
          WORKSPACE_NAV[3], // Tasks
          RECORDS_NAV[2],   // Profile
        ].map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              onFocus={() => prefetchRoute(item.path)}
              className={cn(
                'min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer min-w-0',
                isActive
                  ? 'text-[#047857] dark:text-[#10B981] bg-[#047857]/10 dark:bg-[#10B981]/15 font-semibold'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate w-full text-center leading-tight">{t(item.nameKey)}</span>
            </button>
          );
        })}
      </nav>

      <ContactSupportModal
        isOpen={supportOpen}
        onClose={() => setSupportOpen(false)}
        source="workspace"
      />
    </div>
  );
}
