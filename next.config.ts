import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.20.231"],
  serverExternalPackages: ["@prisma/adapter-pg", "@prisma/client", "@prisma/query-plan-executor", "pg"],
};

export default nextConfig;
