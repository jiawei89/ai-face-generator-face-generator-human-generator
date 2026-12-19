// Post-build step: brings the large runtime files into dist/ from pinned sources.
//
// 1. The synthesis model (StyleGAN2 FFHQ, fp32 ONNX, ~121 MB) is not part of the
//    source tree: its parts were uploaded to the site's GitHub release `models-v1`
//    and are pinned by bytes + sha256 in public/models/models-manifest.json.
//    They are downloaded into dist/models/ and verified here.
// 2. The onnxruntime-web WASM runtime is copied from node_modules (version pinned
//    by package-lock.json) into dist/ort/. The 29 MB jsep binary exceeds the 25 MB
//    per-file cap, so it is split into 20 MB parts and reassembled in the browser;
//    the split map with sha256s is written to models/ort-runtime.json.
//
// Idempotent: verified files are left untouched, so repeated builds are no-ops.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const manifest = JSON.parse(readFileSync("public/models/models-manifest.json", "utf8"));
let failed = 0;

for (const p of manifest.synthesis.parts) {
  const dest = join("dist", "models", p.file);
  try {
    if (existsSync(dest)) {
      const buf = readFileSync(dest);
      if (buf.length === p.bytes && sha256(buf) === p.sha256) {
        console.log(`fetch-models: ok (cached) ${p.file}`);
        continue;
      }
    }
    console.log(`fetch-models: downloading ${manifest.synthesis.urlBase}/${p.file}`);
    const res = await fetch(`${manifest.synthesis.urlBase}/${p.file}`, { redirect: "follow" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length !== p.bytes) throw new Error(`size ${buf.length} != ${p.bytes}`);
    const got = sha256(buf);
    if (got !== p.sha256) throw new Error(`sha256 ${got} != ${p.sha256}`);
    mkdirSync(join("dist", "models"), { recursive: true });
    writeFileSync(dest, buf);
    console.log(`fetch-models: ok ${p.file} ${buf.length}B`);
  } catch (e) {
    console.error(`fetch-models: FAILED ${p.file}: ${e.message}`);
    failed++;
  }
}
if (failed) {
  console.error(`fetch-models: ${failed} part(s) failed`);
  process.exit(1);
}

// onnxruntime-web runtime -> dist/ort/
const ORT = "node_modules/onnxruntime-web/dist";
const version = JSON.parse(readFileSync("node_modules/onnxruntime-web/package.json", "utf8")).version;
mkdirSync(join("dist", "ort"), { recursive: true });
const PART = 20 * 1024 * 1024;
const recorded = { version, partSize: PART, files: [], jsepParts: [] };
for (const f of ["ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  const src = join(ORT, f);
  if (!existsSync(src)) throw new Error(`missing ${src}`);
  const buf = readFileSync(src);
  const dest = join("dist", "ort", f);
  if (!existsSync(dest) || statSync(dest).size !== buf.length) writeFileSync(dest, buf);
  recorded.files.push({ file: `ort/${f}`, bytes: buf.length, sha256: sha256(buf) });
}
const jsep = readFileSync(join(ORT, "ort-wasm-simd-threaded.jsep.wasm"));
for (let i = 0; i < jsep.length; i += PART) {
  const name = `ort-wasm-simd-threaded.jsep.wasm.p${String(i / PART).padStart(2, "0")}`;
  const buf = jsep.subarray(i, i + PART);
  const dest = join("dist", "ort", name);
  if (!existsSync(dest) || statSync(dest).size !== buf.length) writeFileSync(dest, buf);
  recorded.jsepParts.push({ file: `ort/${name}`, bytes: buf.length, sha256: sha256(buf) });
}
// The API bundle itself is also served from /ort/ (not imported from
// node_modules): importing the package would make the bundler follow its
// `new URL("ort-wasm-simd-threaded.jsep.wasm", import.meta.url)` and copy the
// 29 MB binary into _next/static/media, breaking the per-file deploy cap.
const BUNDLE = "ort.all.bundle.min.mjs";
const bundleBuf = readFileSync(join(ORT, BUNDLE));
const bundleDest = join("dist", "ort", BUNDLE);
if (!existsSync(bundleDest) || statSync(bundleDest).size !== bundleBuf.length) writeFileSync(bundleDest, bundleBuf);
recorded.bundle = { file: `ort/${BUNDLE}`, bytes: bundleBuf.length, sha256: sha256(bundleBuf) };
const record = JSON.stringify(recorded, null, 1);
writeFileSync(join("public", "models", "ort-runtime.json"), record);
writeFileSync(join("dist", "models", "ort-runtime.json"), record);
console.log(`fetch-models: ort ${version} runtime in dist/ort (${recorded.jsepParts.length} jsep parts)`);
console.log("fetch-models: done");
