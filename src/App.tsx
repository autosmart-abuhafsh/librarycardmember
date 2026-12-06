import React, { useEffect, useState } from 'react';
import type { AppSettings, UserProfile } from './types';
import { api, setAuthToken, setOnUnauthorized } from './services/api';
import { OFFICIAL_LOGO_PATH } from './utils/domain';
import { AdminLayout } from './components/AdminLayout';
import { LoginView } from './components/LoginView';
import { MemberLayout } from './components/MemberLayout';
import { ToastProvider } from './components/ToastContext';

const FALLBACK_SETTINGS: AppSettings = {
  id: 'global',
  appName: 'AUTOSMART MEMBER HUB',
  subtitle: 'Digital Membership Portal',
  portalDescription:
    'Portal digital terpadu anggota Autosmart Education Service untuk mengakses perpustakaan sumber belajar, platform unggulan, dan kartu identitas anggota resmi.',
  brandName: 'AUTOSMART EDUCATION SERVICE',
  registrationNote: 'Reg. DEPDIKNAS NO. : 421.9/06/3503/420.304/2004',
  logoURL: OFFICIAL_LOGO_PATH,
  primaryColor: '#5DB9EA',
  accentColor: '#ED1F25',
  defaultCardTemplate: 'classic-sky',
  defaultShowQR: true,
  defaultShowPhoto: true,
  defaultExpiryMonths: 12,
  updatedAt: new Date().toISOString(),
};

function AppShell() {
  const [bootLoading, setBootLoading] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const loadBranding = async () => {
    try {
      const res = await api.getPublicBranding();
      setSettings(res.settings);
      setNeedsAdminSetup(res.needsAdminSetup);
      setPasscodeRequired(res.passcodeRequired);
    } catch {
      // Keep safe defaults if server is starting
    } finally {
      setBootLoading(false);
    }
  };

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthToken(null);
      setCurrentUser(null);
    });
    loadBranding();
    return () => setOnUnauthorized(null);
  }, []);

  const handleAuthSuccess = (token: string, user: UserProfile) => {
    setAuthToken(token);
    setCurrentUser(user);
    setNeedsAdminSetup(false);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    loadBranding();
  };

  if (bootLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-3">
          <img
            src={OFFICIAL_LOGO_PATH}
            alt="Autosmart Logo"
            className="h-16 w-16 animate-pulse object-contain"
          />
          <p className="text-xs font-semibold text-slate-500">Memuat Autosmart Member Hub...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginView
        settings={settings}
        needsAdminSetup={needsAdminSetup}
        passcodeRequired={passcodeRequired}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (currentUser.role === 'admin') {
    return (
      <AdminLayout
        user={currentUser}
        settings={settings}
        onSettingsUpdated={setSettings}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <MemberLayout
      initialUser={currentUser}
      initialSettings={settings}
      onLogout={handleLogout}
    />
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
