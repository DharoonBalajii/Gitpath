import { withSentryConfig } from '@sentry/nextjs/config';

const isProd = process.env.NODE_ENV === 'production';
const sentryEnabled = Boolean(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN);

// Baseline security headers applied to every response.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browser=()' },
  // Clickjacking + HSTS only in production — X-Frame-Options would block the dev preview iframe.
  ...(isProd
    ? [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
      ]
    : []),
];

/** Reads code into syntax trees, one file per language (lib/logic/code/parser.ts) */
const codeReader = [
  './node_modules/web-tree-sitter/tree-sitter.wasm',
  ...['javascript', 'typescript', 'tsx', 'python', 'java', 'go'].map(
    (language) => `./node_modules/tree-sitter-wasms/out/tree-sitter-${language}.wasm`,
  ),
];
/** Runs the examples in lessons (lib/logic/run/sandbox.ts) */
const codeRunner = ['./node_modules/@jitl/quickjs-wasmfile-release-sync/dist/emscripten-module.wasm'];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // One folder with everything the server needs, for the Docker image
  output: process.env.BUILD_STANDALONE === '1' ? 'standalone' : undefined,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'avatars.githubusercontent.com' },
      { protocol: 'https', hostname: 'github.com' },
    ],
  },
  // Loaded from node_modules as they are, because they bring files of their own along or only run in Node.js
  serverExternalPackages: [
    'bullmq',
    'ioredis',
    'tar',
    'ts-morph',
    'web-tree-sitter',
    'tree-sitter-wasms',
    'quickjs-emscripten-core',
    '@jitl/quickjs-wasmfile-release-sync',
    'glob',
  ],
  // These are opened by path while the app runs, so a build that copies only what is imported misses them
  outputFileTracingIncludes: {
    '/api/repositories': codeReader,
    '/api/snippets': codeReader,
    '/api/lessons/**': codeRunner,
    '/learn/**': codeRunner,
  },
};

export default sentryEnabled
  ? withSentryConfig(nextConfig, {
      silent: true,
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      widenClientFileUpload: true,
      disableLogger: true,
    })
  : nextConfig;
