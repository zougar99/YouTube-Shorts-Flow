import type { MetadataRoute } from "next";

/** Web app manifest: the dashboard can be installed on a phone or desktop. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Maqass",
    short_name: "Maqass",
    description:
      "Turn your long-form videos into YouTube Shorts: clip, caption, schedule and publish.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#09090b",
    theme_color: "#dc2626",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
