import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Electron runs the built server from .next/standalone (see electron/main.js).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["better-sqlite3"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
