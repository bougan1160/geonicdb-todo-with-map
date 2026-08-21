import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Global Constraints: CPU コアの 50% 以下。コア数固定のハードコードは
    // 他マシン・CI で違反しうるため相対指定にする。
    maxWorkers: '50%',
    env: {
      VITE_GEONICDB_URL: 'https://geonicdb.geolonia.com/',
      VITE_GEONICDB_TENANT: 'your-tenant',
    },
  },
});
