import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { localPatterns: [] },
  outputFileTracingExcludes: { "/*": [".drop-board/**/*", "public/uploads/**/*"] },
  async headers() {
    return [{
      source: "/api/:path*",
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }];
  },
};

export default nextConfig;
