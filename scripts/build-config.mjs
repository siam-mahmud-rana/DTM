// Vercel build step: writes assets/js/config.js from environment variables.
// Only the public URL and the anon/publishable key are used. Never use the service_role key here.
import { writeFileSync } from "node:fs";
const url = (process.env.SUPABASE_URL || "").trim();
const key = (process.env.SUPABASE_ANON_KEY || "").trim();
if (!url || !key) {
  console.log("[build-config] SUPABASE_URL / SUPABASE_ANON_KEY not set - keeping assets/js/config.js as it is.");
  process.exit(0);
}
if (key.split(".").length === 3) {
  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString());
    if (payload.role === "service_role") { console.error("[build-config] REFUSING: this is a service_role key. Use the anon/publishable key."); process.exit(1); }
  } catch {}
}
if (/service_role|sb_secret_/.test(key)) { console.error("[build-config] REFUSING: secret key detected. Use the anon/publishable key."); process.exit(1); }
writeFileSync("assets/js/config.js", `window.DTM_CONFIG = ${JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key, SUPABASE_JS_VERSION: "2.57.4" }, null, 2)};\n`);
console.log("[build-config] assets/js/config.js written.");
