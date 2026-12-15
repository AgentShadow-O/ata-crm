import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ATA Consulting CRM",
    short_name: "ATA CRM",
    description: "Leads, pipeline and clients for ATA Consulting",
    start_url: "/leads",
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#132B29",
    icons: [
      { src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/logo.png", sizes: "192x192", type: "image/png", purpose: "any" },
    ],
  };
}
