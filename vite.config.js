import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// MOCK=1 swaps the Supabase data layer for an in-memory one (used by the UI test).
export default defineConfig({
  resolve: process.env.MOCK
    ? { alias: [{ find: /^\.\/store\.js$/, replacement: fileURLToPath(new URL('./test/mock-store.js', import.meta.url)) }] }
    : {},
});
