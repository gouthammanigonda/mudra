import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveApiProxyTarget } from './src/shared/config/apiProxy';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'MUDRA_');
  return {
    plugins: [react()],
    server: {
      proxy: { '/api': resolveApiProxyTarget(env.MUDRA_API_PROXY_TARGET) },
    },
  };
});
