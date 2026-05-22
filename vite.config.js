import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The base path matches the repository name for GitHub Pages.
// If you rename the repo, update this value accordingly.
export default defineConfig({
  plugins: [react()],
  base: '/editorial-ai-ontology/',
});
