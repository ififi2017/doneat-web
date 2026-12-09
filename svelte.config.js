import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
export default {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({ pages: "build", assets: "build", fallback: "404.html", strict: true }),
    alias: {
      // The shared rules live in Off-Work-Countdown, pinned as a submodule.
      // Its files import each other as "@/lib/…", so "@" is its root.
      "@": "vendor/off-work-countdown",
    },
    // "/" plus every language page; [lang] lists its own entries.
    prerender: { entries: ["*"] },
    csp: {
      mode: "hash",
      directives: {
        "default-src": ["self"],
        "script-src": ["self"],
        "style-src": ["self", "unsafe-inline"],
        "img-src": ["self", "data:", "blob:"],
        "font-src": ["self"],
        "connect-src": ["self"],
        "manifest-src": ["self"],
        "worker-src": ["self"],
        "base-uri": ["none"],
        "form-action": ["none"],
        "object-src": ["none"],
      },
    },
  },
};
