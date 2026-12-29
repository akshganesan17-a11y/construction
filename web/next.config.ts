import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["web-push", "@electric-sql/pglite", "pg", "onnxruntime-web", "jpeg-js"],
  // The bill reader opens these files itself, so the build has to be told to bring them.
  outputFileTracingIncludes: { "/bills": ["./ocr/*", "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm}"] },
  turbopack: { root: import.meta.dirname },
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }, { source: "/:path*", headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
    ] }];
  },
};
export default config;
