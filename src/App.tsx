import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { AppSettings, UserProfile } from './types';
import { api, setAuthToken, setOnUnauthorized } from './services/api';
import { OFFICIAL_LOGO_PATH } from './utils/domain';
import { ThemeProvider } from './contexts/ThemeContext';
import { AdminLayout } from './components/AdminLayout';
import { LoginView } from './components/LoginView';
import { MemberLayout } from './components/MemberLayout';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SplashLoader } from './components/SplashLoader';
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
  const [splashMode, setSplashMode] = useState<'website' | 'portal' | null>('website');
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const loadBranding = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthToken(null);
      setCurrentUser(null);
      setSplashMode(null);
    });
    loadBranding();
    return () => setOnUnauthorized(null);
  }, [loadBranding]);

  const handleAuthSuccess = (token: string, user: UserProfile) => {
    setAuthToken(token);
    setCurrentUser(user);
    setNeedsAdminSetup(false);
    setSplashMode('portal');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setSplashMode(null);
    loadBranding();
  };

  const handleSplashComplete = useCallback(() => {
    setSplashMode(null);
  }, []);

  const handleBackendReconfigured = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    setSplashMode('website');
    setBootLoading(true);
    loadBranding();
  }, [loadBranding]);

  const showSplash = splashMode !== null || bootLoading;

  return (
    <>
      <AnimatePresence mode="wait">
        {showSplash && (
          <SplashLoader
            key={splashMode ?? 'website'}
            mode={splashMode ?? 'website'}
            logoUrl={settings.logoURL || OFFICIAL_LOGO_PATH}
            appName={settings.appName}
            brandName={settings.brandName}
            durationMs={3400}
            userName={currentUser?.fullName}
            userRole={currentUser?.role}
            onComplete={handleSplashComplete}
          />
        )}
      </AnimatePresence>

      {!showSplash && (
        <>
          {!currentUser ? (
            <LoginView
              settings={settings}
              needsAdminSetup={needsAdminSetup}
              passcodeRequired={passcodeRequired}
              onAuthSuccess={handleAuthSuccess}
            />
          ) : currentUser.role === 'admin' ? (
            <AdminLayout
              user={currentUser}
              settings={settings}
              onSettingsUpdated={setSettings}
              onBackendReconfigured={handleBackendReconfigured}
              onLogout={handleLogout}
            />
          ) : (
            <MemberLayout
              initialUser={currentUser}
              initialSettings={settings}
              onLogout={handleLogout}
            />
          )}
        </>
      )}

      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </ThemeProvider>
  );
}
