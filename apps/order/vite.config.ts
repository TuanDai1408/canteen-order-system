import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

function qzLocalSignPlugin(): Plugin {
  return {
    name: 'qz-local-sign-api',
    configureServer(server) {
      server.middlewares.use('/api/qz-sign', (req, res) => {
        if (req.method !== 'POST' && req.method !== 'GET') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        const keyPath = path.resolve(__dirname, '../../qz-certs/private-key.pem');
        let privateKey = (process.env.QZ_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
        if (!privateKey && fs.existsSync(keyPath)) {
          privateKey = fs.readFileSync(keyPath, 'utf8').trim();
        }

        if (!privateKey) {
          res.statusCode = 503;
          res.end('QZ_PRIVATE_KEY is not configured locally.');
          return;
        }

        const signAndRespond = (toSign: string) => {
          if (!toSign) {
            res.statusCode = 400;
            res.end('Missing "request" payload to sign.');
            return;
          }
          try {
            const signer = crypto.createSign('SHA512');
            signer.update(toSign, 'utf8');
            signer.end();
            const signature = signer.sign(privateKey, 'base64');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(signature);
          } catch (err) {
            console.error('[qz-local-sign-api] Sign error:', err);
            res.statusCode = 500;
            res.end('Failed to sign QZ Tray request.');
          }
        };

        if (req.method === 'GET') {
          const url = new URL(req.url || '/', 'http://localhost');
          signAndRespond(url.searchParams.get('request') || '');
          return;
        }

        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          let toSign = body;
          try {
            const parsed = JSON.parse(body);
            if (typeof parsed?.request === 'string') {
              toSign = parsed.request;
            }
          } catch {}
          signAndRespond(toSign);
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), qzLocalSignPlugin()],
  envDir: path.resolve(__dirname, '../..'),
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(
      process.env.VITE_SUPABASE_URL || 'https://auxmpozdvuvefnyfclcp.supabase.co'
    ),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(
      process.env.VITE_SUPABASE_ANON_KEY ||
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF1eG1wb3pkdnV2ZWZueWZjbGNwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk5OTcxMDAsImV4cCI6MjEwNTU3MzEwMH0.6q5tNRbOnd-4DFrRRXK_CZ1Zx1tirnsOKHT4mSYcIUY'
    ),
  },
  resolve: {
    alias: {
      '@canteen/shared': path.resolve(__dirname, '../../packages/shared/src'),
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
