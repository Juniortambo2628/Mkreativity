import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installChunkReload } from '@okjt/ui/helpers';
import './index.css';
import App from './App';
import { reportErrors } from './errorReports';

// A deploy replaces every built file, so a tab left open from before it asks for
// pages that are gone. Reload once into the new build (the OKJT kit's handler).
installChunkReload();
reportErrors();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
