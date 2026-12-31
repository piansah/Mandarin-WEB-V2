import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: {
    position: "top-right",
  },
  serverExternalPackages: ["node-edge-tts"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        ],
      },
    ];
  },
  images: {
    localPatterns: [
      {
        pathname: "/char/**",
        search: "?v=20261223-2",
      },
      {
        pathname: "/badge/**",
        search: "",
      },
      {
        pathname: "/badge/**",
        search: "?v=20261231-2",
      },
      {
        pathname: "/badge/label_tier/**",
        search: "?v=20261223-5",
      },
      {
        pathname: "/backround%20profile_light.jpeg",
        search: "",
      },
      {
        pathname: "/backround%20profile_dark.jpeg",
        search: "",
      },
      {
        pathname: "/dashboard/**",
        search: "",
      },
      {
        pathname: "/banner-dashboard_light.jpeg",
        search: "",
      },
      {
        pathname: "/banner-dashboard_dark.jpeg",
        search: "",
      },
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lnrtzyvhnqzkomklyfct.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

import withBundleAnalyzer from '@next/bundle-analyzer';

const analyzer = withBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

export default analyzer(nextConfig);
