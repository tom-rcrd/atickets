import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "aTickets",
    short_name: "aTickets",
    description: "Scan et suivi des tickets de caisse",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F5F5F3",
    theme_color: "#F5F5F3",
    lang: "fr",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
