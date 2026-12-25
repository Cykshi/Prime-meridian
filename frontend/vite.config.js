import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

const cesiumSource = "node_modules/cesium/Build/Cesium";
const cesiumBaseUrl = "cesiumStatic";

export default defineConfig({
  define: {
    CESIUM_BASE_URL: JSON.stringify(`/${cesiumBaseUrl}`),
  },
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: [
        {
          src: `${cesiumSource}/ThirdParty/**/*`,
          dest: `${cesiumBaseUrl}/ThirdParty`,
          rename: { stripBase: true },
        },
        {
          src: `${cesiumSource}/Workers/**/*`,
          dest: `${cesiumBaseUrl}/Workers`,
          rename: { stripBase: true },
        },
        {
          src: `${cesiumSource}/Assets/**/*`,
          dest: `${cesiumBaseUrl}/Assets`,
          rename: { stripBase: true },
        },
        {
          src: `${cesiumSource}/Widgets/**/*`,
          dest: `${cesiumBaseUrl}/Widgets`,
          rename: { stripBase: true },
        },
      ],
    }),
  ],
});
