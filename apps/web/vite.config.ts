import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveApiProxyTarget } from './src/shared/config/apiProxy';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'MUDRA_');
  return {
    plugins: [
      react(),
      {
        name: 'mudra-local-review',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use((request, response, next) => {
            const url = request.url ?? '';
            if (url === '/preview' || url.startsWith('/preview?')) {
              response.statusCode = 302;
              response.setHeader('Location', '/preview/' + url.slice('/preview'.length));
              response.end();
              return;
            }
            next();
          });
        },
      },
    ],
    build: {
      // Do not mix the private acceptance, public preview and ordinary foundation artifacts.
      outDir:
        mode === 'identity-acceptance'
          ? 'dist-identity-acceptance'
          : mode === 'identity-preview'
            ? 'dist-identity-preview'
            : 'dist',
    },
    server: {
      proxy: { '/api': resolveApiProxyTarget(env.MUDRA_API_PROXY_TARGET) },
    },
  };
});
