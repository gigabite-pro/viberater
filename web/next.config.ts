import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@viberater/shared"],
  // A production build can live next to the dev server's .next (NEXT_DIST_DIR=.next-prod).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Devpost gallery stills (public/devpost-gallery): readable by devpost.com for the submission upload.
  async headers() {
    return [{ source: "/devpost-gallery/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "https://devpost.com" }] }];
  },
};

export default nextConfig;
