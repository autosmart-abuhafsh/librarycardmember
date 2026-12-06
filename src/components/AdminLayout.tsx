import React, { useState } from 'react';
import {
  Activity,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { AppSettings, UserProfile } from '../types';
import { OFFICIAL_LOGO_PATH } from '../utils/domain';
import { AdminActivities } from './admin/AdminActivities';
import { AdminLibrary } from './admin/AdminLibrary';
import { AdminMemberCards } from './admin/AdminMemberCards';
import { AdminMembers } from './admin/AdminMembers';
import { AdminOverview } from './admin/AdminOverview';
import { AdminSettings } from './admin/AdminSettings';

export type AdminTab = 'overview' | 'members' | 'library' | 'cards' | 'activities' | 'settings';

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'members', label: 'Manajemen Member', icon: Users },
  { id: 'library', label: 'Library Management', icon: FolderKanban },
  { id: 'cards', label: 'Member Card', icon: CreditCard },
  { id: 'activities', label: 'Aktivitas', icon: Activity },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export function AdminLayout({
  user,
  settings,
  onSettingsUpdated,
  onLogout,
}: {
  user: UserProfile;
  settings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const handleSelectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#35373B] text-white">
      {/* Brand Lockup */}
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1">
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
          <p className="truncate font-display text-sm font-bold tracking-tight text-white">
            AUTOSMART
          </p>
          <p className="truncate text-[11px] font-medium text-[#5DB9EA]">Admin Console</p>
        </div>
      </div>

      {/* Nav Links */}
      <nav aria-label="Navigasi Admin" className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#5DB9EA] text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Profile + Logout */}
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 min-w-0">
          <p className="truncate text-xs font-bold text-white">{user.fullName}</p>
          <p className="font-mono-tabular truncate text-[11px] text-slate-400">{user.memberId}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#ED1F25] hover:border-[#ED1F25]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="rounded-lg border border-slate-200 p-2 text-[#35373B] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">
                {settings.appName} / Admin
              </p>
              <h1 className="truncate font-display text-lg font-bold text-[#35373B]">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold text-[#35373B]">{user.fullName}</p>
              <p className="text-[11px] text-[#5DB9EA]">Administrator</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#35373B] hover:border-[#ED1F25] hover:text-[#ED1F25]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {activeTab === 'overview' && (
            <AdminOverview onNavigate={(t) => setActiveTab(t)} />
          )}
          {activeTab === 'members' && (
            <AdminMembers currentAdminUid={user.uid} settings={settings} />
          )}
          {activeTab === 'library' && <AdminLibrary />}
          {activeTab === 'cards' && <AdminMemberCards settings={settings} />}
          {activeTab === 'activities' && <AdminActivities />}
          {activeTab === 'settings' && (
            <AdminSettings settings={settings} onSettingsUpdated={onSettingsUpdated} />
          )}
        </main>
      </div>
    </div>
  );
}
