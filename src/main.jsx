import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@astryxdesign/core/reset.css';
import './index.css';
import '@astryxdesign/core/astryx.css';
import { Theme } from '@astryxdesign/core/theme';
import { themes, defaultThemeSlug } from './astryx-themes';
import App from './App.jsx';
import { startSyncListener } from './utils/syncManager.js';

// Start the offline sync listener once at app bootstrap.
// Queued mutations will be drained automatically when the device comes online.
startSyncListener();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Theme theme={themes[defaultThemeSlug]}>
      <App />
    </Theme>
  </StrictMode>
);
