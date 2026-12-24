import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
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
