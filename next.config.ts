import type { NextConfig } from "next";

// Comma-separated list of extra dev origins, e.g. "**.example.com,localhost:3001".
// Useful when the dev server is reached through a reverse proxy / tunnel.
const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // googleapis is a large, Node-only package: keep it out of the server bundle
  // and load it from node_modules at runtime.
  serverExternalPackages: ["googleapis"],
  allowedDevOrigins,
  poweredByHeader: false,
};

export default nextConfig;
