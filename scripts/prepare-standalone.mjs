import { access, cp, mkdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const staticAssets = path.join(root, ".next", "static");
const standaloneNext = path.join(standalone, ".next");

await mkdir(standaloneNext, { recursive: true });
await cp(staticAssets, path.join(standaloneNext, "static"), { recursive: true, force: true });

const publicAssets = path.join(root, "public");
try {
  await access(publicAssets);
  await cp(publicAssets, path.join(standalone, "public"), { recursive: true, force: true });
} catch (error) {
  if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
}
