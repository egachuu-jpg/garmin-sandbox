import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['pg', '@modelcontextprotocol/sdk'],
};

export default nextConfig;
