import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import Screens from './Screens';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[new URLSearchParams(window.location.search).get('path') || '/']}>
        <Screens />
      </MemoryRouter>
    </QueryClientProvider>
  </StrictMode>,
);
