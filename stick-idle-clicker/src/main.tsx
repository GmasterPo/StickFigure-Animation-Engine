import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './engine/instance';
import { registerSupabaseCloudSync } from './utils/cloudSync';

// Upload local saves to Supabase in the background. No-op when the build has
// no Supabase URL/anon key; local saves work the same either way.
registerSupabaseCloudSync();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root was not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
