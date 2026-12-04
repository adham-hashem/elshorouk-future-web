import type { NextConfig } from "next";

const API_URL = (process.env.API_URL || "http://localhost:5080").replace(/\/$/, "");

const nextConfig: NextConfig = {
  output: "standalone",
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    // Keep visited/prefetched pages in the client router cache so back/forward and repeat clicks are instant.
    staleTimes: { dynamic: 30, static: 180 },
  },
  // In production nginx sends /api/* straight to the API; this keeps `npm run dev` working too.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
