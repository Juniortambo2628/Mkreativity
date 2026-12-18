import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), viteSingleFile()],
  build: { assetsInlineLimit: 100000000 },
  resolve: { dedupe: ['react','react-dom','react-router-dom','react-router','@tanstack/react-query','framer-motion','lucide-react','react-hot-toast','react-hook-form'] },
});
