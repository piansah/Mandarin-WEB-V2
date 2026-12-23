import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: {
    position: "top-right",
  },
  serverExternalPackages: ["node-edge-tts"],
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
        pathname: "/backround%20profile.jpeg",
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
