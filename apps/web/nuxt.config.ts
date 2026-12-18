export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  modules: ["@nuxt/ui"],
  components: [
    { path: "~/components/landing", pathPrefix: false },
    { path: "~/components/ui", pathPrefix: false },
  ],
  css: ["~/assets/css/main.css"],
  devtools: { enabled: false },
  ssr: true,
  routeRules: {
    "/": { prerender: true },
    "/app/**": { headers: { "cache-control": "private, no-store" } },
    "/login": { headers: { "cache-control": "private, no-store" } },
    "/register": { headers: { "cache-control": "private, no-store" } },
  },
  runtimeConfig: {
    siteUrl: process.env.APP_ORIGIN || "http://localhost:3000",
    public: {
      siteUrl: process.env.APP_ORIGIN || "http://localhost:3000",
    },
  },
  typescript: {
    strict: true,
    typeCheck: false,
  },
});
