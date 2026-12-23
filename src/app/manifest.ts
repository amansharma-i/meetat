import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MeetAt",
    short_name: "MeetAt",
    description:
      "Low-latency video meetings and town-hall conferencing for 100+ participants.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0e14",
    theme_color: "#0b0e14",
    orientation: "any",
    categories: ["productivity", "communication", "business"],
    icons: [
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
