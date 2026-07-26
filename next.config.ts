import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // workspaceVSCode altında onlarca proje var; üst klasörlerdeki lockfile'lar
  // Turbopack'in kökü yanlış seçmesine yol açıyor. Kökü açıkça pinliyoruz.
  turbopack: { root: path.resolve(".") },
};

export default nextConfig;
