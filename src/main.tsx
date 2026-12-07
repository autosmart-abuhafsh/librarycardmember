import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

try {
  registerSW({
    immediate: true,
    onOfflineReady() {
      // Service worker cached app shell for offline access
    },
  });
} catch {
  // Ignore SW registration failures in non-SW environments
}

createRoot(document.getElementById('root')!).render(<App />);
