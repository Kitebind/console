import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import titles from "./src/pages.json";

// Multi-page React site: each src/pages/<name>.tsx is one page with its own bundle, titled in src/pages.json.
// There are no HTML files. The build writes dist/pages.json and src/index.js sends the document for each URL.
const pages: Record<string, string> = titles;

function reactPages(): Plugin {
  return {
    name: "react-pages",
    generateBundle(_options, bundle) {
      const out: Record<string, { title: string; js: string; preload: string[]; css: string[] }> = {};
      for (const entry of Object.values(bundle)) {
        if (entry.type !== "chunk" || !entry.isEntry) continue;
        const preload = new Set<string>(), css = new Set<string>();
        const walk = (file: string) => {
          const chunk = bundle[file];
          if (chunk?.type !== "chunk") return;
          chunk.viteMetadata?.importedCss.forEach((c) => css.add(c));
          for (const next of chunk.imports) if (!preload.has(next)) { preload.add(next); walk(next); }
        };
        walk(entry.fileName);
        out[entry.name] = { title: pages[entry.name], js: entry.fileName, preload: [...preload], css: [...css] };
      }
      this.emitFile({ type: "asset", fileName: "pages.json", source: JSON.stringify(out, null, 2) });
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url || "").split("?")[0];
        const name = path === "/magic/consume" ? "magic-consume" : path.replace(/^\/app\//, "/").slice(1);
        if (!Object.hasOwn(pages, name)) return next();
        const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${pages[name]} · Kitebind</title></head><body><div id="root"></div><script type="module" src="/src/pages/${name}.tsx"></script></body></html>`;
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(await server.transformIndexHtml(req.url!, doc));
      });
    },
  };
}

export default defineConfig({
  appType: "custom",
  plugins: [react(), tailwindcss(), reactPages()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    outDir: "dist", emptyOutDir: true, sourcemap: false,
    rollupOptions: { input: Object.fromEntries(Object.keys(pages).map((n) => [n, `src/pages/${n}.tsx`])) },
  },
  server: { proxy: { "/api": "http://127.0.0.1:9310", "/v1": "http://127.0.0.1:9310", "/challenge": "http://127.0.0.1:9310", "/healthz": "http://127.0.0.1:9310" } },
});
