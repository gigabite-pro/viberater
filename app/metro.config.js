// /shared lives outside /app (linked via file:../shared), so Metro must watch the repo root
// and resolve shared's own dependency (@noble/hashes) from the root node_modules.
const { getDefaultConfig } = require("expo/metro-config");
const fs = require("fs");
const path = require("path");

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, "..");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [path.join(repoRoot, "shared"), path.join(repoRoot, "node_modules")];
config.resolver.nodeModulesPaths = [
  path.join(projectRoot, "node_modules"),
  path.join(repoRoot, "node_modules"),
];
// three.js ships both an ES module and a CommonJS build. Our code imports one and
// @react-three/fiber/native requires the other, which loads TWO copies of three
// ("Multiple instances of Three.js") and breaks R3F's prop handling. Pin every
// `import "three"` to the single CommonJS file.
const threeEntry = require.resolve("three", { paths: [projectRoot] });
// @noble/hashes (shared's hashing) imports its own "@noble/hashes/crypto", which trips
// Metro's package-exports check and floods the log with warnings on every rebuild. Point it
// at the non-Node build directly (the phone has no Node crypto).
const nobleCrypto = path.join(repoRoot, "node_modules", "@noble", "hashes", "crypto.js");
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "three") return { type: "sourceFile", filePath: threeEntry };
  if ((moduleName === "@noble/hashes/crypto" || moduleName === "@noble/hashes/crypto.js") && fs.existsSync(nobleCrypto)) {
    return { type: "sourceFile", filePath: nobleCrypto };
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
