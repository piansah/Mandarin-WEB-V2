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
        pathname: "/badge/streak/**",
        search: "?v=20261223-3",
      },
      {
        pathname: "/badge/kata/**",
        search: "?v=20261223-4",
      },
      {
        pathname: "/badge/label_tier/**",
        search: "?v=20261223-5",
      },
      {
        pathname: "/badge/tier/murid_baru.png",
        search: "?v=20261223-6",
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
