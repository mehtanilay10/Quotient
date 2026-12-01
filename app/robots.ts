import type { MetadataRoute } from "next";

// Block all crawlers while the site is private. Note this is advisory only —
// scrapers that ignore robots.txt still generate requests; SITE_REQUIRE_AUTH
// is the enforcement layer.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: "/",
      },
    ],
  };
}
