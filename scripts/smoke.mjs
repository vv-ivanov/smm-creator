const base = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const checks = [
  ["/", (text) => text.includes("AI-SMM")],
  ["/api/health", (text) => text.includes('"ok"')],
  ["/robots.txt", (text) => text.includes("Sitemap:")],
  ["/sitemap.xml", (text) => text.includes("<urlset")],
  ["/login", (text) => text.includes("login") || text.length > 100],
];
for (const [path, assert] of checks) {
  const response = await fetch(`${base}${path}`);
  const text = await response.text();
  if (!response.ok || !assert(text)) {
    throw new Error(`Smoke check failed: ${path} returned ${response.status}`);
  }
  console.log(`OK ${path}`);
}
