import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  typedRoutes: true,
  // Sans ceci, `next dev` génère un AGENTS.md dans le dépôt.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { rules: { '*.css': { loaders: ['@tailwindcss/turbopack'] } } },
};

export default nextConfig;
