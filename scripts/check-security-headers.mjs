// Run after next build. Start a fresh loopback-only Next server per deployment mode.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";

const cli = createRequire(import.meta.url).resolve("next/dist/bin/next");
const pages = [
  ["marketplace", "/legal"],
  ["admin-private", "/admin-connexion"],
  ["super-admin-private", "/super-admin-connexion"],
];

async function getNonce(url) {
  const response = await fetch(url, {
    redirect: "error",
    headers: { Connection: "close" },
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, 200, url.pathname);
  const { headers } = response;
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.match(headers.get("strict-transport-security"), /^max-age=31536000; includeSubDomains$/i);
  assert.match(headers.get("cache-control"), /\bno-store\b/);
  const csp = headers.get("content-security-policy");
  assert.ok(csp, "Expected a Content Security Policy");
  const directives = csp.split(";").map((s) => s.trim());
  assert.ok(directives.includes("frame-ancestors 'none'"));
  assert.ok(directives.includes("object-src 'none'"));
  const scripts = directives.find((s) => s.startsWith("script-src "));
  assert.ok(scripts);
  assert.doesNotMatch(scripts, /'unsafe-(inline|eval)'/);
  const nonce = scripts.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(nonce, "Expected a script nonce");
  const html = await response.text();
  assert.ok(html.includes('nonce="' + nonce + '"'), "HTML must use the nonce from the response policy");
  return nonce;
}

for (const [mode, path] of pages) {
  const server = spawn(process.execPath, [cli, "start", "-H", "127.0.0.1", "-p", "0"], {
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      REVANT_DEPLOYMENT_MODE: mode,
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-placeholder",
      SUPABASE_SERVICE_ROLE_KEY: "test-placeholder",
    },
  });
  const stopped = once(server, "exit");
  const timeout = setTimeout(() => server.kill("SIGKILL"), 60000);
  try {
    let origin;
    for await (const line of createInterface({ input: server.stdout })) {
      origin = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (origin) break;
    }
    assert.ok(origin, "Next.js did not start for " + mode);
    const url = new URL(path, origin);
    assert.notEqual(await getNonce(url), await getNonce(url), "Each page load must use a fresh nonce");
    console.log(mode, path, "OK");
  } finally {
    server.kill();
    await stopped;
    clearTimeout(timeout);
  }
}
