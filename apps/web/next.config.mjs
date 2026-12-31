/** @type {import('next').NextConfig} */
const nextConfig = {
  agentRules: false,
  // The workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@fishbelly/core", "@fishbelly/pipeline"],
  // Loads its .wasm from its own folder, so it must not be bundled.
  serverExternalPackages: ["manifold-3d"],
};

export default nextConfig;
