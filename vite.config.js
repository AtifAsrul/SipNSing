import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), ['VERCEL_ENV', 'VITE_DEMO']);
    // Preview builds contain a local-only store. Never fall through to the live
    // database just because a preview visitor follows a link to another desk.
    const demo = mode === 'demo' || env.VITE_DEMO === 'true' ||
        (env.VERCEL_ENV === 'preview' && env.VITE_DEMO !== 'false');
    const local = (name) => fileURLToPath(new URL('./src/demo/' + name + '.js', import.meta.url));
    return {
        plugins: [react()],
        optimizeDeps: { include: ['qrcode.react'] },
        build: {
            rollupOptions: {
                output: {
                    // Keep the Firestore SDK cacheable across event UI releases.
                    manualChunks(id) {
                        if (id.includes('/node_modules/@firebase/firestore/')) return 'firestore';
                    },
                },
            },
        },
        define: { 'import.meta.env.SIP_DEMO': JSON.stringify(demo) },
        resolve: {
            alias: demo ? [
                { find: /^firebase\/firestore$/, replacement: local('firestore') },
                { find: /^\.\.?\/firebase$/, replacement: local('firebase') },
                { find: /^\.\.\/staffSession$/, replacement: local('staffSession') },
            ] : [],
        },
    };
});
