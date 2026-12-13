import type { NextConfig } from "next";
import { connectSrc } from "./src/lib/csp";
import { withSentryConfig } from "@sentry/nextjs";

const isDev = process.env.NODE_ENV !== "production";

// Content-Security-Policy. Scripts stay on this origin (Next.js needs inline bootstrap scripts, so
// 'unsafe-inline' remains; 'unsafe-eval' is dev only). Network calls are limited to the vendors listed in connectSrc (Convex, Liveblocks,
// LiveKit, Deepgram). Only North Foundry's own sites can frame the app (the WebflowX preview on northfoundry.co);
// nothing else can, and nothing can load plugins or change the base URL / form targets.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  `connect-src ${connectSrc()}`,
  "worker-src 'self' blob:",
  // PDFs shared in chat can be previewed in place; they are served from Convex storage
  "frame-src https://*.convex.cloud",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self' https://northfoundry.co https://*.northfoundry.co",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  // (X-Frame-Options can't name an allowed site, so framing is controlled by CSP frame-ancestors above)
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // camera, microphone and screen sharing are needed for meetings; everything else is off
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Once webflowx.northfoundry.co is live, set WFX_CANONICAL_HOST=webflowx.northfoundry.co on Vercel and the old
  // *.vercel.app address forwards there (same path), so old links, bookmarks and invites keep working.
  async redirects() {
    const host = process.env.WFX_CANONICAL_HOST
    if (!host) return []
    return [{ source: "/:path*", has: [{ type: "host" as const, value: "webflow-x.vercel.app" }], destination: `https://${host}/:path*`, permanent: false }]
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The signed-in app, sign-in and invite pages get a stricter per-request (nonce) policy from middleware.ts instead.
      { source: "/((?!(?:dashboard|auth|join)(?:/|$)).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
      // The theme script blocks the first paint, so it must never wait on a network check: serve it from the browser
      // cache and refresh it in the background.
      { source: "/theme-boot.js", headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }] },
      // Images, icons and the PWA manifest in /public are not content-hashed, so Next sends them as "always
      // revalidate". A week in the cache (refreshed in the background) removes a round trip per image on every visit.
      { source: "/:path*.(png|jpg|jpeg|webp|avif|svg|ico|gif|woff2)", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }] },
      { source: "/icons/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }] },
      // the service worker must always be fetched fresh so updates roll out
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  compress: true,
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  experimental: {
    // Keep visited / prefetched pages in the browser for a while so going back and forth between sections is instant
    // instead of waiting on a server round trip each time. Pages fetch their live data from Convex themselves.
    staleTimes: { dynamic: 60, static: 300 },
    // Only bundle the icons / helpers that are actually used.
    optimizePackageImports: [
      "lucide-react",
      "@fluentui/react-icons",
      "react-icons",
      "@tabler/icons-react",
      "date-fns",
      "radix-ui",
      "motion",
      "recharts",
      "react-use",
    ],
  },
  turbopack: {
    resolveAlias: {
      yjs: "./node_modules/yjs/dist/yjs.mjs"
    }
  }
};

// Sentry wraps the build only when a DSN is set, so a deployment without one is byte-for-byte what it
// was before: no plugin, no source-map upload, no extra step that can fail a deploy.
export default process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      // uploading source maps needs SENTRY_AUTH_TOKEN; without it the build still works, untraced
      silent: true,
      widenClientFileUpload: true,
      // Sentry's own tunnel route would need its own CSP entry and middleware exception; reports go
      // straight to the ingest host named in connectSrc instead.
      tunnelRoute: undefined,
      disableLogger: true,
    })
  : nextConfig;
