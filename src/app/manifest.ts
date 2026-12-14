import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "DentálníKeramika",
    short_name: "DK Rezervace",
    description: "Rezervace skenů a pronájmu technika — Dentální keramika.",
    lang: "cs",
    start_url: "/portal/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F1F5F6",
    theme_color: "#0697BC",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nová rezervace", url: "/rezervace", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Administrace", url: "/admin", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
