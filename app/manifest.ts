import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    // Identifies the installed app, so start_url can change later.
    id: "/",
    name: "zenread",
    short_name: "zenread",
    description: "A quiet RSS reader",
    start_url: "/channel",
    display: "standalone",
    // A manifest has one splash colour for both themes; dark never flashes white.
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      { src: "/icon1.png", sizes: "192x192", type: "image/png" },
      { src: "/icon2.png", sizes: "512x512", type: "image/png" },
      // The same image: the letter sits inside the maskable safe zone.
      {
        src: "/icon2.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
