import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles.css';

const container = document.getElementById('root');

if (!container) {
  throw new Error('index.html is missing #root');
}

const root = createRoot(container);

/**
 * The app is imported dynamically so a module that throws while loading — `src/config` rejecting a
 * missing `VITE_API_URL` is the one that actually happens — renders the reason instead of leaving a
 * blank page and a line in the console. A static import would fail before any of this runs.
 */
void import('./app/app.component')
  .then(({ App }) => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    root.render(
      <pre style={{ padding: '2rem', color: '#f87171', whiteSpace: 'pre-wrap' }}>
        The app failed to start.
        {'\n\n'}
        {error instanceof Error ? error.message : String(error)}
        {'\n\n'}
        Copy packages/web/.env.example to packages/web/.env if you have not already.
      </pre>,
    );
  });
