import { noindexPaths } from "./lib/seo/pruned.mjs";
import { permanentRedirects } from "./lib/seo/redirects.mjs";

const nextConfig = {
  reactCompiler: true,
  typescript: { ignoreBuildErrors: Boolean(process.env.CHECK_BUILD) },
  reactStrictMode: process.env.NODE_ENV === "production",
  htmlLimitedBots: /.*/,

  images: {
    formats: ["image/avif", "image/webp"],
  },

  devIndicators: {
    position: "bottom-right",
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
        ],
      },
      ...[...noindexPaths].map((path) => ({
        source: path,
        headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }],
      })),
    ];
  },

  async redirects() {
    return permanentRedirects;
  },
};

export default nextConfig;
