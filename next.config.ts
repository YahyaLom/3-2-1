import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Docker imajinda calisirken minimal bir sunucu paketi uretilir
  // (.next/standalone). Yerel gelistirmeyi etkilemez.
  output: "standalone",
  // workspaceVSCode altında onlarca proje var; üst klasörlerdeki lockfile'lar
  // Turbopack'in kökü yanlış seçmesine yol açıyor. Kökü açıkça pinliyoruz.
  turbopack: { root: path.resolve(".") },
};

export default nextConfig;

