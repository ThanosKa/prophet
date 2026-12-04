import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/account/",
        "/auth-success",
        "/sign-in/",
        "/sign-up/",
      ],
    },
    sitemap: "https://prophetchrome.com/sitemap.xml",
  };
}
