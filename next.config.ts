import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The paired unpacked extension is a separate origin in local development.
  // Keep the allowlist exact; workspace mutations still require same-origin auth,
  // and /api/assistant requires its revocable bearer token.
  allowedDevOrigins: [
    process.env.APPLYFLOW_EXTENSION_ID || "fblepkkknkajpgpbokjcclhfpndodlgm",
  ],
};

export default nextConfig;
