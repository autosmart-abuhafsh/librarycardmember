import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CreditCard,
  Home,
  LogOut,
  Menu,
  User,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  AppSettings,
  CategoryItem,
  LibraryItem,
  MemberCardConfig,
  UserProfile,
} from '../types';
import { api } from '../services/api';
import { OFFICIAL_LOGO_PATH } from '../utils/domain';
import { ThemeToggleButton } from '../contexts/ThemeContext';
import { PWAInstallButton } from './PWAInstallButton';
import { MemberCardPage } from './member/MemberCardPage';
import { MemberHome } from './member/MemberHome';
import { MemberLibrary } from './member/MemberLibrary';
import { MemberProfile } from './member/MemberProfile';
import { useToast } from './ToastContext';

export type MemberTab = 'home' | 'library' | 'card' | 'profile';

const MEMBER_NAV: { id: MemberTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'card', label: 'Member Card Saya', icon: CreditCard },
  { id: 'profile', label: 'Profil Saya', icon: User },
];

export function MemberLayout({
  initialUser,
  initialSettings,
  onLogout,
}: {
  initialUser: UserProfile;
  initialSettings: AppSettings;
  onLogout: () => void;
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<MemberTab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<UserProfile>(initialUser);
  const [settings, setSettings] = useState<AppSettings>(initialSettings);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [card, setCard] = useState<MemberCardConfig | null>(null);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getMemberDashboard()
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        setSettings(res.settings);
        setCategories(res.categories);
        setLibrary(res.library);
        setCard(res.card);
        setActivities(res.activities);
      })
      .catch((err) => {
        if (!active) return;
        showToast('Gagal memuat portal', err instanceof Error ? err.message : 'Error', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectTab = (tab: MemberTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const initials = user.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#5DB9EA]/30 bg-white p-1">
          <img
            src={settings.logoURL || OFFICIAL_LOGO_PATH}
            alt="Logo Autosmart"
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = OFFICIAL_LOGO_PATH;
            }}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-bold text-[#35373B] dark:text-white">
            AUTOSMART
          </p>
          <p className="truncate text-[11px] font-medium text-[#5DB9EA]">Member Hub</p>
        </div>
      </div>

      <nav aria-label="Navigasi Member" className="flex-1 space-y-1 px-3 py-4">
        {MEMBER_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#EAF6FD] text-[#35373B] dark:bg-sky-950/60 dark:text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-[#35373B] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-[#5DB9EA]' : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile PWA install block inside sidebar too for effortless mobile access */}
      <div className="px-4 pb-3 lg:hidden">
        <PWAInstallButton className="w-full justify-center" />
      </div>

      <div className="border-t border-slate-200 p-4 dark:border-slate-800">
        <div className="mb-3 flex items-center gap-2.5">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF6FD] text-xs font-bold text-[#35373B] dark:bg-sky-950 dark:text-[#5DB9EA]">
              {initials || 'AS'}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#35373B] dark:text-white">
              {user.fullName}
            </p>
            <p className="font-mono-tabular truncate text-[11px] text-[#5DB9EA]">{user.memberId}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#35373B] transition-colors hover:border-[#ED1F25] hover:bg-red-50 hover:text-[#ED1F25] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-red-950/40 dark:hover:text-red-400"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-slate-950">
      <aside className="no-print hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[80vw]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="rounded-lg border border-slate-200 p-2 text-[#35373B] dark:border-slate-700 dark:text-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#5DB9EA]">
                Assalamu&apos;alaikum, {user.fullName}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Status:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">{user.status}</strong> ·{' '}
                {user.memberCategory}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            <ThemeToggleButton />
            <button
              type="button"
              onClick={() => handleSelectTab('profile')}
              aria-label="Profil Saya"
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#35373B] hover:border-[#5DB9EA] dark:border-slate-700 dark:text-slate-200"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 rounded-md object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#EAF6FD] text-[10px] font-bold dark:bg-sky-950 dark:text-[#5DB9EA]">
                  {initials || 'AS'}
                </span>
              )}
              <span className="hidden sm:inline">Profil</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#35373B] hover:border-[#ED1F25] hover:text-[#ED1F25] dark:border-slate-700 dark:text-slate-200 dark:hover:border-[#ED1F25] dark:hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          {loading ? (
            <div className="space-y-4">
              <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
                <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
                <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <MemberHome
                  user={user}
                  settings={settings}
                  library={library}
                  categories={categories}
                  activities={activities}
                  onNavigate={(t) => setActiveTab(t)}
                />
              )}
              {activeTab === 'library' && (
                <MemberLibrary library={library} categories={categories} />
              )}
              {activeTab === 'card' && card && (
                <MemberCardPage user={user} card={card} settings={settings} />
              )}
              {activeTab === 'profile' && (
                <MemberProfile user={user} onUserUpdated={setUser} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
