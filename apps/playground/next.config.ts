import type { NextConfig } from 'next';

const config: NextConfig = {
  // The design system is read from its source, so an edit in packages/ui shows here as it is saved.
  transpilePackages: ['@sovereignfs/ui'],
  // The repository's AGENTS.md is the one copy of the conventions.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // It would sit over the screen being looked at, twice.
  devIndicators: false,
  reactStrictMode: true,
};

export default config;
