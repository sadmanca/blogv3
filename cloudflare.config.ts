import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'blogv3',
    compatibilityDate: '2026-09-23',
  },
});
