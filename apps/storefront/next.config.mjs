import bundleAnalyzer from "@next/bundle-analyzer";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
  analyzerMode: "json",
  openAnalyzer: false,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "lucide-react/dist/esm/icons",
      "@supabase/supabase-js",
      "@radix-ui/react-accordion",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
    ],
  },
  images: {
    loader: "custom",
    loaderFile: "./cloudinary-loader.ts",
    formats: ["image/webp"],
    deviceSizes: [480, 640, 828, 1080, 1200],
    imageSizes: [48, 96, 128, 256],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "zeuhfqevqjkbzwdaxjuv.supabase.co" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Content-Security-Policy", value: "upgrade-insecure-requests; frame-ancestors 'self'" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/_next/image/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/icons/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/brand/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/categories/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/gadget/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/blog/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
    ];
  },
  async rewrites() {
    const { storefrontAdminRewrites } = await import(
      "../../packages/shared/lib/storefront-admin-routing.mjs"
    );
    return [
      ...storefrontAdminRewrites(process.env),
      // IndexNow key file for INDEXNOW_KEY; static files in /public win first.
      { source: "/:key([A-Za-z0-9-]{8,128}).txt", destination: "/api/indexnow-key/:key" },
    ];
  },
  async redirects() {
    const { storefrontAdminRedirects } = await import(
      "../../packages/shared/lib/storefront-admin-redirects.mjs"
    );
    return [
      ...storefrontAdminRedirects(process.env),
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.buyntryy.com" }],
        destination: "https://buyntryy.com/:path*",
        permanent: true,
      },
      // Categories the owner decided not to run: send old Google URLs to the shop page.
      { source: "/products/ring-light", destination: "/products", permanent: true },
      { source: "/products/selfie-stick", destination: "/products", permanent: true },
      { source: "/products/tripod", destination: "/products", permanent: true },
      { source: "/beta", destination: "/", permanent: true },
      { source: "/beta/:path*", destination: "/", permanent: true },
      { source: "/home2", destination: "/", permanent: true },
      { source: "/home2/:path*", destination: "/", permanent: true },
      { source: "/products2", destination: "/products", permanent: true },
      { source: "/products2/:category", destination: "/products/:category", permanent: true },
      { source: "/product2/:slug", destination: "/product/:slug", permanent: true },
      {
        source: "/blog/smartwatch-features-worth-paying-for",
        destination: "/blog/amoled-calling-smartwatch-pakistan",
        permanent: true,
      },
      {
        source: "/blog/true-wireless-earbuds-buying-guide",
        destination: "/blog/best-tws-earbuds-pakistan-2026",
        permanent: true,
      },
      {
        source: "/blog/gan-chargers-explained",
        destination: "/blog/65w-gan-charger-pakistan-guide",
        permanent: true,
      },
    ];
  },
};

export default withBundleAnalyzer(nextConfig);
