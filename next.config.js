/** @type {import('next').NextConfig} */
const nextConfig = {
  // Shown in the editor's developer keynote: the build date and the commit the build came from.
  env: {
    NEXT_PUBLIC_APP_BUILD_DATE: new Date().toISOString().slice(0, 10),
    NEXT_PUBLIC_APP_COMMIT: (process.env.VERCEL_GIT_COMMIT_SHA || "local").slice(0, 7),
  },
  // Server-side PDF (lib/pdf.ts): Chromium ships its own binary and must not be bundled.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // The featured image (lib/featuredImage.ts) reads the callbox-featured-image skill's logo and
  // fonts from assets/featured-image on the server.
  outputFileTracingIncludes: {
    "/api/**": ["./assets/featured-image/**"],
    // Chromium's compressed browser files are loaded at run time, so the build doesn't find them on
    // its own ("…/@sparticuz/chromium/bin does not exist"). Only the routes that render PDFs and
    // featured images get them (~70MB), not every API function.
    "/api/featured/draft": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/api/cron/featured": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/api/cron/top-clients/resume": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
};

module.exports = nextConfig;
