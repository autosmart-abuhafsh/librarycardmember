import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { AppSettings, UserProfile } from './types';
import { api, isGasModeActive, setAuthToken, setOnUnauthorized } from './services/api';
import { isAdminPortalPath, OFFICIAL_LOGO_PATH } from './utils/domain';
import { ThemeProvider } from './contexts/ThemeContext';
import { AdminLayout } from './components/AdminLayout';
import { LoginView, type LoginPortalMode } from './components/LoginView';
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
  const [backendNeedsGas, setBackendNeedsGas] = useState(false);
  const [loginPortal, setLoginPortal] = useState<LoginPortalMode>(() =>
    typeof window !== 'undefined' && isAdminPortalPath(window.location.pathname, window.location.search)
      ? 'admin'
      : 'member'
  );
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const loadBranding = useCallback(async () => {
    try {
      const res = await api.getPublicBranding();
      setSettings(res.settings);
      setNeedsAdminSetup(res.needsAdminSetup);
      setPasscodeRequired(res.passcodeRequired);
      setBackendNeedsGas(false);
    } catch {
      // On static hosting (e.g. Vercel.app) without VITE_GAS_WEB_APP_URL set yet,
      // flag backendNeedsGas so Admin Portal can connect Google Apps Script directly.
      setBackendNeedsGas(!isGasModeActive());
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

  useEffect(() => {
    const onPopState = () => {
      setLoginPortal(
        isAdminPortalPath(window.location.pathname, window.location.search) ? 'admin' : 'member'
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleSwitchPortal = useCallback((mode: LoginPortalMode) => {
    setLoginPortal(mode);
    if (typeof window !== 'undefined') {
      const targetPath = mode === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  }, []);

  const handleAuthSuccess = (token: string, user: UserProfile) => {
    setAuthToken(token);
    setCurrentUser(user);
    setNeedsAdminSetup(false);
    setBackendNeedsGas(false);
    setSplashMode('portal');
  };

  const handleLogout = () => {
    const wasAdmin = currentUser?.role === 'admin';
    setAuthToken(null);
    setCurrentUser(null);
    setSplashMode(null);
    if (wasAdmin) {
      handleSwitchPortal('admin');
    }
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
              portalMode={loginPortal}
              needsAdminSetup={needsAdminSetup}
              passcodeRequired={passcodeRequired}
              backendNeedsGas={backendNeedsGas}
              onSwitchPortal={handleSwitchPortal}
              onGasConnected={loadBranding}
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
