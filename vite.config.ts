import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import { getServiceUrl, isPublicKey } from "./src/shared/public-config.ts";

export default defineConfig(({ mode }) => {
  const {
    VITE_PUBLIC_BASE = "/",
    VITE_SUPABASE_URL = "",
    VITE_SUPABASE_PUBLISHABLE_KEY = "",
  } = loadEnv(mode, process.cwd(), "VITE_");
  if (!/^\/(?:[A-Za-z0-9._-]+\/)*$/.test(VITE_PUBLIC_BASE)) {
    throw new Error(
      "VITE_PUBLIC_BASE must be a slash-delimited application path.",
    );
  }
  if (
    (VITE_SUPABASE_URL || VITE_SUPABASE_PUBLISHABLE_KEY) &&
    (!getServiceUrl(VITE_SUPABASE_URL) ||
      !isPublicKey(VITE_SUPABASE_PUBLISHABLE_KEY))
  ) {
    throw new Error(
      "Provide a Supabase origin and a publishable key. Privileged keys are forbidden in Vite.",
    );
  }
  const service = getServiceUrl(VITE_SUPABASE_URL);
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: https://i.ytimg.com/vi/" +
      (service
        ? " " + service + "/storage/v1/object/sign/exercise-images/"
        : ""),
    "frame-src https://www.youtube-nocookie.com/embed/",
    "media-src 'self' blob:",
    "connect-src 'self'" + (service ? " " + service : ""),
    "object-src 'none'",
    "form-action 'self'",
    "base-uri 'none'",
  ].join("; ");
  return {
    base: VITE_PUBLIC_BASE,
    plugins: [
      react(),
      tailwind(),
      {
        name: "fitfood-content-security-policy",
        apply: "build",
        transformIndexHtml: {
          order: "pre",
          handler: () => [
            {
              tag: "meta",
              attrs: {
                "http-equiv": "Content-Security-Policy",
                content: policy,
              },
              injectTo: "head-prepend",
            },
          ],
        },
      },
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: "supabase",
                test: /[\\/]node_modules[\\/]@supabase[\\/]/,
              },
              {
                name: "react-runtime",
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              },
              { name: "validation", test: /[\\/]node_modules[\\/]zod[\\/]/ },
            ],
          },
        },
      },
    },
  };
});
