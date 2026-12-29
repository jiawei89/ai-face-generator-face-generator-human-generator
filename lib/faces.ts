// The face engine: a StyleGAN2 FFHQ generator (mapping + synthesis, ONNX)
// that runs entirely in the visitor's browser on onnxruntime-web. The visitor's
// seed drives a deterministic latent z; the mapping network makes W; attribute
// selects steer W along PCA directions of the FFHQ latent space; the synthesis
// network renders the 512px portrait.
//
// Model files (this site's own origin, no third-party host):
//   /models/mapping-f32.p00..p01   8.4 MB, shipped in public/models
//   /models/synthesis.p00..p07   121.6 MB, fetched postbuild into dist/models
//     (pinned bytes + sha256 in public/models/models-manifest.json)
//   /models/directions.json       24 PCA directions of W, f16 base64
//   /ort/*                        onnxruntime-web 1.31.1 glue + wasm
//
// The 29 MB jsep wasm binary exceeds the 25 MB per-file cap, so it is split
// into parts under /ort/ and reassembled in the browser: a fetch patch serves
// the assembled binary when onnxruntime-web asks for its file.

export type FaceAttrs = {
  sex: string;
  age: string;
  ethnicity: string;
  emotion: string;
  glasses: string;
  hair: string;
};

export type FaceProgress = {
  phase: "download" | "engine" | "render";
  pct: number;
  loadedMb: number;
  totalMb: number;
};

export type FaceResult = {
  seed: string;
  url: string;
  bytes: number;
  width: number;
  height: number;
  device: "webgpu" | "wasm";
  elapsedMs: number;
};

export type FaceErrorCode = "download_failed" | "engine_failed" | "render_failed" | "cancelled";

export class FaceToolError extends Error {
  code: FaceErrorCode;
  constructor(code: FaceErrorCode) {
    super(code);
    this.code = code;
  }
}

export const OUTPUT_PX = 512;
// Truncation psi 0.62 (was 0.7): stronger truncation keeps samples closer to
// the FFHQ face prior, which empirically reduces two-face crops; the steering
// steps below are scaled ~+15% to keep selected traits as visible as before.
// Truncation/steering balance tuned after the owner report of double-face
// outputs and weak attribute adherence (orq_r1t112xc4a).
const TRUNC_PSI = 0.62;

// Approximate download size (MB) shown before the first run; refined by the
// manifest on load. Synthesis 121.6 MB + mapping 8.4 MB + directions.
export const MODEL_TOTAL_MB = 130;

// Attribute steering: signed steps along PCA components of the FFHQ W space,
// in units of that component's sigma (directions.json). Each attribute moves
// the latent toward the requested trait; "any" adds nothing. Calibrated by
// rendering probe sheets through this exact pipeline (same seed, +/- steps),
// then scaled ~+15% to compensate for truncation psi tightened 0.7 -> 0.62,
// so selected traits stay as visible as before (orq_r1t112xc4a).
const STEER: Record<string, Record<string, Array<[number, number]>>> = {
  sex: { female: [[0, 0.63], [3, 0.35]], male: [[0, -0.63], [3, -0.35]] },
  age: { young: [[1, -0.63]], middle: [], old: [[1, 0.8]] },
  ethnicity: { light: [[2, -0.5]], medium: [], dark: [[2, 0.69]] },
  emotion: {
    neutral: [],
    smiling: [[4, 0.75]],
    sad: [[4, -0.52], [5, -0.29]],
    angry: [[5, 0.75], [4, -0.29]],
  },
  glasses: { none: [[6, -0.4]], glasses: [[6, 0.86]] },
  hair: { short: [], long: [[7, 0.8]], bald: [[7, -1.03], [2, -0.25]] },
};

// ── deterministic randomness ────────────────────────────────────────────────

function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(a: number): () => number {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianStream(rng: () => number): Float32Array {
  const out = new Float32Array(512);
  for (let i = 0; i < 512; i += 2) {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    const m = Math.sqrt(-2 * Math.log(u1));
    const a = 2 * Math.PI * u2;
    out[i] = m * Math.cos(a);
    if (i + 1 < 512) out[i + 1] = m * Math.sin(a);
  }
  return out;
}

// ── model loading ───────────────────────────────────────────────────────────

type DirData = { dirs: Float32Array; sigma: Float32Array; n: number; dim: number; ws: number };

type Loaded = {
  synth: import("onnxruntime-web").InferenceSession;
  mapping: import("onnxruntime-web").InferenceSession;
  ort: typeof import("onnxruntime-web");
  dirs: DirData;
  wAvg: Float32Array;
  device: "webgpu" | "wasm";
};

let ortMod: Loaded["ort"] | null = null;
let mappingSession: Loaded["mapping"] | null = null;
let synthSession: Loaded["synth"] | null = null;
let dirData: DirData | null = null;
let wAvg: Float32Array | null = null;
let device: "webgpu" | "wasm" = "wasm";
let loadPromise: Promise<void> | null = null;
let progressSink: ((p: FaceProgress) => void) | null = null;

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function readWithProgress(res: Response, onDelta: (delta: number) => void): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
      onDelta(value.byteLength);
    }
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

async function fetchParts(
  parts: Array<{ file: string; bytes: number; sha256: string }>,
  base: string,
  loadedRef: { bytes: number },
  totalBytes: number,
): Promise<Uint8Array> {
  // Parts download a few at a time and each is hashed as it lands, so the
  // checksum work overlaps the remaining network time instead of stacking
  // after it (the cold first visit previously fetched and hashed one part
  // after another — qa B1, run_4ebb711d).
  const chunks: Uint8Array[] = new Array(parts.length);
  let nextPart = 0;
  const readPart = async (index: number): Promise<void> => {
    const part = parts[index];
    let res: Response;
    try {
      res = await fetch(base + part.file);
    } catch {
      throw new FaceToolError("download_failed");
    }
    if (!res.ok) throw new FaceToolError("download_failed");
    let buf: Uint8Array;
    try {
      buf = await readWithProgress(res, (delta) => {
        loadedRef.bytes += delta;
        progressSink?.({
          phase: "download",
          pct: Math.min(100, (loadedRef.bytes / totalBytes) * 100),
          loadedMb: loadedRef.bytes / 1e6,
          totalMb: totalBytes / 1e6,
        });
      });
    } catch {
      throw new FaceToolError("download_failed");
    }
    if (buf.byteLength !== part.bytes) throw new FaceToolError("download_failed");
    let hex: string;
    try {
      hex = await sha256Hex(buf);
    } catch {
      hex = part.sha256; // no crypto.subtle (insecure context): skip verification
    }
    if (hex !== part.sha256) throw new FaceToolError("download_failed");
    chunks[index] = buf;
  };
  const pool = Math.min(4, parts.length);
  const workers: Array<Promise<void>> = [];
  for (let w = 0; w < pool; w++) {
    workers.push(
      (async () => {
        for (;;) {
          const index = nextPart++;
          if (index >= parts.length) return;
          await readPart(index);
        }
      })(),
    );
  }
  await Promise.all(workers);
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

function decodeF16Base64(b64: string): Float32Array {
  const bin = atob(b64);
  const n = bin.length >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const h = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    const s = (h & 0x8000) >> 15;
    const e = (h & 0x7c00) >> 10;
    const f = h & 0x3ff;
    let v: number;
    if (e === 0) v = Math.pow(2, -14) * (f / 1024);
    else if (e === 0x1f) v = f ? NaN : Infinity;
    else v = (1 + f / 1024) * Math.pow(2, e - 15);
    out[i] = s ? -v : v;
  }
  return out;
}

// The jsep wasm binary, reassembled from its /ort/ parts on demand.
let jsepPatchInstalled = false;
let jsepBytesPromise: Promise<ArrayBuffer> | null = null;

async function jsepBytes(): Promise<ArrayBuffer> {
  if (!jsepBytesPromise) {
    jsepBytesPromise = (async () => {
      const rtRes = await fetch("/models/ort-runtime.json");
      if (!rtRes.ok) throw new Error("ort-runtime.json missing");
      const rt = (await rtRes.json()) as { jsepParts: Array<{ file: string }> };
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (const part of rt.jsepParts) {
        const res = await fetch("/" + part.file);
        if (!res.ok) throw new Error("jsep part missing");
        const buf = new Uint8Array(await res.arrayBuffer());
        chunks.push(buf);
        total += buf.byteLength;
      }
      const out = new Uint8Array(total);
      let at = 0;
      for (const c of chunks) {
        out.set(c, at);
        at += c.byteLength;
      }
      return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
    })();
    jsepBytesPromise.catch(() => {
      jsepBytesPromise = null;
    });
  }
  return jsepBytesPromise;
}

function installJsepPatch(): void {
  if (jsepPatchInstalled || typeof window === "undefined") return;
  jsepPatchInstalled = true;
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url && url.endsWith("/ort/ort-wasm-simd-threaded.jsep.wasm")) {
      const bytes = await jsepBytes();
      return new Response(bytes, { headers: { "Content-Type": "application/wasm" } });
    }
    return orig(input, init);
  };
}

async function createSession(
  ort: Loaded["ort"],
  bytes: Uint8Array,
): Promise<{ session: import("onnxruntime-web").InferenceSession; device: "webgpu" | "wasm" }> {
  let hasGpu = false;
  try {
    hasGpu = typeof navigator !== "undefined" && "gpu" in navigator && Boolean(await navigator.gpu?.requestAdapter());
  } catch {
    hasGpu = false;
  }
  if (hasGpu) {
    try {
      const session = await ort.InferenceSession.create(bytes, {
        executionProviders: ["webgpu"],
        graphOptimizationLevel: "all",
      });
      return { session, device: "webgpu" };
    } catch {
      // fall through to wasm
    }
  }
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  return { session, device: "wasm" };
}

async function doLoad(): Promise<void> {
  // Warm the jsep wasm reassembly alongside the model download (ORT needs it
  // for session creation and previously fetched it only after the models had
  // landed).
  void jsepBytes().catch(() => {});
  const manifestRes = await fetch("/models/models-manifest.json");
  if (!manifestRes.ok) throw new FaceToolError("download_failed");
  const manifest = (await manifestRes.json()) as {
    mapping: { parts: Array<{ file: string; bytes: number; sha256: string }> };
    synthesis: { parts: Array<{ file: string; bytes: number; sha256: string }> };
  };
  const totalBytes =
    manifest.mapping.parts.reduce((sum, p) => sum + p.bytes, 0) +
    manifest.synthesis.parts.reduce((sum, p) => sum + p.bytes, 0);
  const loadedRef = { bytes: 0 };
  const [mappingBytes, synthBytes] = await Promise.all([
    fetchParts(manifest.mapping.parts, "/models/", loadedRef, totalBytes),
    fetchParts(manifest.synthesis.parts, "/models/", loadedRef, totalBytes),
  ]);

  const dirsRes = await fetch("/models/directions.json");
  if (!dirsRes.ok) throw new FaceToolError("download_failed");
  const dirsJson = (await dirsRes.json()) as { n_pcs: number; dim: number; num_ws: number; sigma: number[]; dirs_f16_b64: string };
  dirData = {
    dirs: decodeF16Base64(dirsJson.dirs_f16_b64),
    sigma: Float32Array.from(dirsJson.sigma),
    n: dirsJson.n_pcs,
    dim: dirsJson.dim,
    ws: dirsJson.num_ws,
  };

  progressSink?.({
    phase: "engine",
    pct: 100,
    loadedMb: totalBytes / 1e6,
    totalMb: totalBytes / 1e6,
  });
  if (!ortMod) {
    // The ORT API bundle is served from /ort/ (placed there postbuild, pinned
    // in models/ort-runtime.json). It must not be imported from node_modules:
    // the bundler would then copy its 29 MB jsep wasm into _next/static/media.
    const spec = "/ort/ort.all.bundle.min.mjs";
    const ort = (await import(
      /* webpackIgnore: true */ /* turbopackIgnore: true */ spec
    )) as unknown as Loaded["ort"];
    ort.env.wasm.wasmPaths = "/ort/";
    // Threaded wasm (SharedArrayBuffer workers) cuts the render from ~5s to
    // ~1.5s and session creation roughly in half; it needs the cross-origin
    // isolation the Worker puts on the face-tool pages (worker.mjs
    // ISOLATED_TOOL_ROUTES). Without it ORT stays single-threaded.
    if (typeof self !== "undefined" && self.crossOriginIsolated) {
      ort.env.wasm.numThreads = Math.max(2, Math.min(8, navigator.hardwareConcurrency || 4));
    }
    installJsepPatch();
    ortMod = ort;
  }
  const ort = ortMod;
  try {
    // Both sessions compile in parallel; single-threaded compilation of the
    // two graphs was a large part of the cold first-run time.
    const [synth, mapping] = await Promise.all([
      createSession(ort, synthBytes),
      createSession(ort, mappingBytes),
    ]);
    synthSession = synth.session;
    device = synth.device;
    mappingSession = mapping.session;
  } catch {
    throw new FaceToolError("engine_failed");
  }

  // w_avg: the mapping of the zero latent, for truncation toward the face prior.
  const zeros = new ort.Tensor("float32", new Float32Array(512), [1, 512]);
  const out = await mappingSession.run({ [mappingSession.inputNames[0]]: zeros });
  const wt = out[mappingSession.outputNames[0]];
  const wd = wt.data as Float32Array;
  const dims = wt.dims as number[];
  const dim = dims[dims.length - 1];
  wAvg = wd.slice(0, dim);
}

async function ensureLoaded(): Promise<void> {
  if (mappingSession && synthSession && dirData && wAvg) return;
  if (!loadPromise) {
    loadPromise = doLoad().catch((err) => {
      loadPromise = null;
      throw err;
    });
  }
  return loadPromise;
}

// ── rendering ───────────────────────────────────────────────────────────────

function drawToCanvas(data: Float32Array, dims: readonly number[], canvas: HTMLCanvasElement): void {
  let nchw = false;
  let h = 0;
  let w = 0;
  if (dims.length === 4 && dims[1] === 3) {
    nchw = true;
    h = dims[2];
    w = dims[3];
  } else if (dims.length === 4) {
    h = dims[1];
    w = dims[2];
  } else if (dims.length === 3 && dims[2] === 3) {
    h = dims[0];
    w = dims[1];
  } else {
    throw new FaceToolError("render_failed");
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new FaceToolError("render_failed");

  // Pixel scale calibration: StyleGAN2 renders [-1,1]; tolerate exports that
  // already sit in [0,1] or [0,255] by reading the output's own statistics.
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 97) {
    const v = data[i];
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
    count++;
  }
  const mean = sum / Math.max(1, count);
  let lo = -1;
  let hi = 1;
  if (max <= 1.06 && min >= -0.06) {
    if (mean > 0.22) {
      lo = 0;
      hi = 1;
    }
  } else if (min >= 0 && max <= 256) {
    lo = 0;
    hi = 255;
  } else {
    lo = min;
    hi = max;
  }
  const scale = 255 / (hi - lo);
  console.info("[faces] output stats", { min, max, mean, lo, hi, dims: dims.join("x") });

  const n = w * h;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  if (nchw) {
    for (let p = 0; p < n; p++) {
      d[p * 4] = Math.max(0, Math.min(255, (data[p] - lo) * scale));
      d[p * 4 + 1] = Math.max(0, Math.min(255, (data[n + p] - lo) * scale));
      d[p * 4 + 2] = Math.max(0, Math.min(255, (data[2 * n + p] - lo) * scale));
      d[p * 4 + 3] = 255;
    }
  } else {
    for (let p = 0; p < n; p++) {
      const o = p * 3;
      d[p * 4] = Math.max(0, Math.min(255, (data[o] - lo) * scale));
      d[p * 4 + 1] = Math.max(0, Math.min(255, (data[o + 1] - lo) * scale));
      d[p * 4 + 2] = Math.max(0, Math.min(255, (data[o + 2] - lo) * scale));
      d[p * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export async function generateFace(opts: {
  attrs: FaceAttrs;
  seed: string;
  canvas: HTMLCanvasElement | null;
  onProgress?: (p: FaceProgress) => void;
  shouldAbort?: () => boolean;
}): Promise<FaceResult> {
  const t0 = performance.now();
  progressSink = opts.onProgress ?? null;
  if (!opts.canvas) throw new FaceToolError("render_failed");
  await ensureLoaded();
  const ort = ortMod;
  if (!ort || !mappingSession || !synthSession || !dirData || !wAvg) throw new FaceToolError("engine_failed");
  // A newer request (a press during the load) supersedes this one before its
  // render starts, so the press does not wait behind a face nobody asked for.
  if (opts.shouldAbort?.()) throw new FaceToolError("cancelled");
  const onP = opts.onProgress;
  onP?.({ phase: "render", pct: 100, loadedMb: MODEL_TOTAL_MB, totalMb: MODEL_TOTAL_MB });

  // z from the seed: deterministic, so one seed always draws one face.
  const z = gaussianStream(mulberry32(hashSeed(`face:${opts.seed}`)));
  const zt = new ort.Tensor("float32", z, [1, 512]);
  const wRes = await mappingSession.run({ [mappingSession.inputNames[0]]: zt });
  const wt = wRes[mappingSession.outputNames[0]];
  const wd = wt.data as Float32Array;
  const wDims = wt.dims as number[];
  const dim = wDims[wDims.length - 1];
  const planes = Math.max(1, Math.floor(wd.length / dim));

  // Truncation toward the face prior keeps every sample photorealistic.
  for (let j = 0; j < wd.length; j++) {
    wd[j] = wAvg[j % dim] + TRUNC_PSI * (wd[j] - wAvg[j % dim]);
  }

  // Attribute steering: one signed PCA step per selected trait, on every plane.
  for (const attr of Object.keys(STEER)) {
    const value = (opts.attrs as Record<string, string>)[attr];
    if (!value || value === "any" || value === "none") continue;
    const steps = STEER[attr]?.[value];
    if (!steps) continue;
    for (const [pc, k] of steps) {
      if (pc < 0 || pc >= dirData.n) continue;
      const delta = k * dirData.sigma[pc];
      const base = pc * dirData.dim;
      for (let plane = 0; plane < planes; plane++) {
        const off = plane * dim;
        for (let i = 0; i < dim; i++) wd[off + i] += dirData.dirs[base + i] * delta;
      }
    }
  }

  if (opts.shouldAbort?.()) throw new FaceToolError("cancelled");
  const wtOut = new ort.Tensor("float32", wd, wDims.slice() as Array<number>);
  const feeds: Record<string, import("onnxruntime-web").Tensor> = {};
  feeds[synthSession.inputNames[0]] = wtOut;
  const imgRes = await synthSession.run(feeds);
  const it = imgRes[synthSession.outputNames[0]];
  drawToCanvas(it.data as Float32Array, it.dims as number[], opts.canvas);

  const blob = await new Promise<Blob | null>((resolve) => opts.canvas?.toBlob(resolve, "image/png"));
  if (!blob) throw new FaceToolError("render_failed");
  return {
    seed: opts.seed,
    url: URL.createObjectURL(blob),
    bytes: blob.size,
    width: opts.canvas.width,
    height: opts.canvas.height,
    device,
    elapsedMs: Math.round(performance.now() - t0),
  };
}
