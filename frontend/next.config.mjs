/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Let the dev server be opened at 127.0.0.1 as well as localhost
  allowedDevOrigins: ['127.0.0.1'],
  // Don't write AGENTS.md helper files into the project during `next dev`
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
