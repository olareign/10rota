import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@10rota/shared"],
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // Nobody can put our pages inside theirs and trick an owner into tapping Approve.
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default config;
