import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Desactivado a propósito: todas las páginas dependen de la sesión del
  // usuario (cookies), así que no hay nada que prerenderizar ni cachear.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
