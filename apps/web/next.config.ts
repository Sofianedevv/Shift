import type { NextConfig } from 'next';

const SECURITY_HEADERS = {
  // Sans `script-src` : Next écrit des scripts dans la page, il faudrait un nonce par requête.
  'Content-Security-Policy': "base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

const nextConfig: NextConfig = {
  // Pour l'image Docker seulement : `next start` refuse ce format, et Windows en gère mal les liens.
  ...(process.env.NEXT_STANDALONE === 'true' && {
    output: 'standalone',
    outputFileTracingRoot: `${import.meta.dirname}/../..`,
  }),
  poweredByHeader: false,
  headers: () => [
    {
      source: '/:path*',
      headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })),
    },
  ],
  typedRoutes: true,
  // Sans ceci, `next dev` génère un AGENTS.md dans le dépôt.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Un CV pèse 5 Mo au plus, plus l'enveloppe du formulaire.
    serverActions: { bodySizeLimit: '5.5mb' },
  },
  turbopack: { rules: { '*.css': { loaders: ['@tailwindcss/turbopack'] } } },
};

export default nextConfig;
