import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: {
    position: "top-right",
  },
  serverExternalPackages: ["node-edge-tts"],
  images: {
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
