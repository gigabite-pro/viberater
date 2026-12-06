// Render a set of stills with one bundle: node scripts/stills.mjs <outDir> <comp> <frame...>
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";

const [outDir, comp, ...frames] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: comp });
for (const f of frames) {
  await renderStill({ serveUrl, composition, frame: Number(f), output: path.join(outDir, `${comp}-${f}.jpg`), imageFormat: "jpeg", jpegQuality: 80, scale: 0.5 });
  process.stdout.write(f + " ");
}
console.log("done");
