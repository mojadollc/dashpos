import { defineCloudflareConfig } from "@opennextjs/cloudflare"

export default defineCloudflareConfig({
  buildCommand: "node scripts/update-sw-version.js && next build",
  dangerous: {
    enableCacheInterception: false,
  },
  overrides: {
    wrapper: "cloudflare-node",
    converter: "edge",
    proxyExternalRequest: "fetch",
  },
})
