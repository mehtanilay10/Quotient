const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

execSync("npx --yes @aws-amplifygen3/adapter-nextjs", { stdio: "inherit" });

const manifestPath = path.join(__dirname, "..", ".amplify", "deployment-manifest.json");
if (!fs.existsSync(manifestPath)) {
  console.error(`Expected Amplify manifest at ${manifestPath}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

if (Array.isArray(manifest.routes)) {
  const before = manifest.routes.length;
  // @aws-amplifygen3/adapter-nextjs@1.1.1 emits up to 4000-char regexes in
  // prerenderArtifactDenyRoutes (e.g. ^/(?:...rsc\.html|...segment\.rsc\.html)/?$)
  // which Amplify's edge router rejects ("the edge would not serve").
  manifest.routes = manifest.routes.filter((route) => {
    const isArtifactDenyRoute =
      typeof route?.source === "string" &&
      route.source.startsWith("^/(?:") &&
      (route.source.includes("rsc\\.html") || route.source.includes("segment\\.rsc\\.html")) &&
      route.target?.kind === "compute";
    return !isArtifactDenyRoute;
  });

  const removed = before - manifest.routes.length;
  if (removed > 0) {
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(
      `[amplify-build] Removed ${removed} oversized prerenderArtifactDenyRoutes from deployment-manifest.json`
    );
  }
}
