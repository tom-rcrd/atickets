import type { NextConfig } from "next";

// Seules les permissions utiles sont accordées : l'appareil photo, sur ce site uniquement.
const permissions = [
  "camera=(self)",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "bluetooth=()",
  "serial=()",
  "hid=()",
  "midi=()",
  "accelerometer=()",
  "gyroscope=()",
  "magnetometer=()",
  "display-capture=()",
  "browsing-topics=()",
].join(", ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Pas de pastille « N » de développement : elle recouvre la barre d'onglets sur téléphone.
  devIndicators: false,
  // Test depuis le téléphone sur le même Wi-Fi (développement uniquement).
  allowedDevOrigins: ["192.168.129.5"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Permissions-Policy", value: permissions },
          // Aucune adresse (donc aucun lien client) n'est transmise aux autres sites.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
