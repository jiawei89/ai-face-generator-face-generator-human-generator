"use client";

// The face generator: one instrument, two specs. On the home route it is the
// parametric generator (six trait selects, data-tool-input on each); on the
// random-face route the same engine runs with no visible parameters (the
// selects fold away) and one tap renders a face. Everything — engine state,
// progress with named stages, the result with its seed, the PNG download —
// happens in this frame.
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Field, Fields, PrimaryAction, ToolFrame } from "../Layout";
import type { UiStrings } from "../../lib/ui-strings";
import { FaceToolError, MODEL_TOTAL_MB, generateFace, type FaceAttrs, type FaceErrorCode } from "../../lib/faces";
import { track } from "../../lib/shipsite-events";
import { OfferCard, PaywallMoments } from "../Paywall";

const ATTR_FIELDS = [
  { id: "sex", labelKey: "fieldSex", options: [["any", "optAny"], ["female", "optFemale"], ["male", "optMale"]] },
  { id: "age", labelKey: "fieldAge", options: [["any", "optAny"], ["young", "optYoung"], ["middle", "optMiddle"], ["old", "optOld"]] },
  { id: "ethnicity", labelKey: "fieldEthnicity", options: [["any", "optAny"], ["light", "optLight"], ["medium", "optMedium"], ["dark", "optDark"]] },
  { id: "emotion", labelKey: "fieldEmotion", options: [["any", "optAny"], ["neutral", "optNeutral"], ["smiling", "optSmiling"], ["sad", "optSad"], ["angry", "optAngry"]] },
  { id: "glasses", labelKey: "fieldGlasses", options: [["any", "optAny"], ["none", "optNoGlasses"], ["glasses", "optGlasses"]] },
  { id: "hair", labelKey: "fieldHair", options: [["any", "optAny"], ["short", "optShort"], ["long", "optLong"], ["bald", "optBald"]] },
] as const;

type AttrField = (typeof ATTR_FIELDS)[number];
type AttrId = AttrField["id"];

// The traits most visitors set stay beside the tool; glasses and hair are the
// rarer ones and fold behind "More options" with the seed form, so the first
// screen asks for six decisions, not eight.
const FOLDED_IDS: readonly AttrId[] = ["glasses", "hair"];
const PRIMARY_FIELDS: readonly AttrField[] = ATTR_FIELDS.filter((field) => !FOLDED_IDS.includes(field.id));
const FOLDED_FIELDS: readonly AttrField[] = ATTR_FIELDS.filter((field) => FOLDED_IDS.includes(field.id));

const DEFAULT_ATTRS: FaceAttrs = { sex: "any", age: "any", ethnicity: "any", emotion: "any", glasses: "any", hair: "any" };

function randomSeed(): string {
  return String(100000 + Math.floor(Math.random() * 900000));
}

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_m, key: string) => String(vars[key] ?? ""));
}

type RunResult = { seed: string; bytes: number; elapsedMs: number; device: string; url: string };
type Phase = "idle" | "loading" | "working" | "done" | "error";
type EnginePhase = "download" | "engine" | "render";

// One honest whole-job scale for the visitor: the model download (real byte
// progress) fills 0–70%, starting the render engine 70–85%, the render itself
// 85–96%; only the finished face reaches 100. The engine and render stages
// emit no byte events, so the bar keeps creeping toward the current stage's
// ceiling instead of freezing.
const PHASE_CEILING: Record<EnginePhase, number> = { download: 70, engine: 85, render: 96 };
function displayProgress(phase: EnginePhase, pct: number): number {
  if (phase === "download") return Math.min(70, Math.max(2, Math.round(pct * 0.7)));
  if (phase === "engine") return 72;
  return 86;
}

export function FaceTool({
  ui,
  variant,
  id,
  capability,
  designPreset,
  autoRun = false,
}: {
  ui: UiStrings;
  variant: "parametric" | "random";
  id: string;
  capability: string;
  /** Trait defaults for a page preset (the route's copy decides them). */
  designPreset?: Partial<FaceAttrs>;
  /** Draw the first face the moment the tool opens instead of waiting in idle. */
  autoRun?: boolean;
}) {
  const initialAttrs: FaceAttrs = { ...DEFAULT_ATTRS, ...designPreset };
  const [attrs, setAttrs] = useState<FaceAttrs>(initialAttrs);
  const [phase, setPhase] = useState<Phase>("idle");
  const [enginePhase, setEnginePhase] = useState<EnginePhase>("download");
  const [displayPct, setDisplayPct] = useState(0);
  const [mb, setMb] = useState<{ loaded: number; total: number }>({ loaded: 0, total: MODEL_TOTAL_MB });
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<FaceErrorCode | null>(null);
  const [resultFlash, setResultFlash] = useState(false);
  const [flash, setFlash] = useState<AttrId | null>(null);
  const [seedText, setSeedText] = useState("");
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const flashTimer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const highlightTimer = useRef<number | null>(null);
  const enginePhaseRef = useRef<EnginePhase>("download");
  const attrsRef = useRef(initialAttrs);
  const resultRef = useRef<RunResult | null>(null);
  const pendingRef = useRef<{ attrs: FaceAttrs; seed: string } | null>(null);
  const runTokenRef = useRef<{ aborted: boolean }>({ aborted: false });

  useEffect(() => {
    attrsRef.current = attrs;
  }, [attrs]);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  const state = phase === "idle" ? "idle" : phase === "error" ? "error" : phase === "done" ? "result" : "working";

  // The download handler reads the very latest state, so a ref stays in sync
  // here and the callback below never acts on a stale closure.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // No byte events arrive while the engine starts or the face renders — the
  // two long, silent stretches a visitor read as a frozen wait. While the job
  // runs, the bar creeps toward the current stage's ceiling on its own, so it
  // never sits still and never reaches 100 before the face is actually done.
  useEffect(() => {
    if (state !== "working") return;
    const timer = window.setInterval(() => {
      setDisplayPct((v) => {
        const ceiling = PHASE_CEILING[enginePhaseRef.current];
        if (v >= ceiling) return v;
        return Math.min(ceiling, v + Math.max(0.4, (ceiling - v) * 0.02));
      });
    }, 300);
    return () => window.clearInterval(timer);
  }, [state]);

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  // Transient inline notice for the download button: set on any failure or
  // not-ready tap, cleared on its own ~2.5s later so the viewport returns to
  // its clean state without a permanent message.
  const showDownloadNotice = useCallback((message: string) => {
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    setDownloadNotice(message);
    noticeTimer.current = window.setTimeout(() => setDownloadNotice(null), 2500);
  }, []);

  // The download never reuses result.url (its object URL can be revoked): a
  // fresh PNG blob is encoded from the live canvas on every click, clicked
  // through a temporary anchor, and its object URL revoked afterwards.
  const downloadFace = useCallback(() => {
    const current = resultRef.current;
    const canvas = canvasRef.current;
    if (stateRef.current !== "result" || !current || !canvas) {
      showDownloadNotice(ui.downloadNotReady);
      return;
    }
    track("export", { format: "png" });
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("toBlob returned no blob"));
      }, "image/png");
    })
      .then((blob) => {
        const href = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = href;
        link.download = `ai-face-${current.seed}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(href), 5000);
        if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
        noticeTimer.current = window.setTimeout(() => setDownloadNotice(null), 2500);
      })
      .catch(() => showDownloadNotice(ui.downloadFailed));
  }, [showDownloadNotice, ui]);

  const run = useCallback(
    async (nextAttrs: FaceAttrs, nextSeed: string) => {
      if (busyRef.current) {
        // One job at a time: a tap while one runs queues the newest request
        // instead of being dropped. When the running job is still working
        // toward the render (download or engine start), it is cancelled so
        // the queued request starts the moment the current attempt yields;
        // if it is already rendering the face, it finishes and the queued
        // one follows.
        pendingRef.current = { attrs: nextAttrs, seed: nextSeed };
        if (enginePhaseRef.current !== "render") runTokenRef.current.aborted = true;
        return;
      }
      busyRef.current = true;
      const token = { aborted: false };
      runTokenRef.current = token;
      setError(null);
      setResult(null);
      setSeedText("");
      setDisplayPct(0);
      enginePhaseRef.current = "download";
      setResultFlash(false);
      setMb({ loaded: 0, total: MODEL_TOTAL_MB });
      setEnginePhase("download");
      setPhase("working");
      try {
        const out = await generateFace({
          attrs: nextAttrs,
          seed: nextSeed,
          canvas: canvasRef.current,
          shouldAbort: () => token.aborted,
          onProgress: (p) => {
            if (token.aborted && p.phase !== "render") return;
            enginePhaseRef.current = p.phase;
            setEnginePhase(p.phase);
            setDisplayPct((v) => Math.max(v, displayProgress(p.phase, p.pct)));
            setMb({ loaded: p.loadedMb, total: p.totalMb });
          },
        });
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = out.url;
        setResult({ seed: out.seed, bytes: out.bytes, elapsedMs: out.elapsedMs, device: out.device, url: out.url });
        setDisplayPct(100);
        setPhase("done");
        // The finished face announces itself: one short ring, so a visitor
        // who glanced away or double-tapped still sees what came back.
        if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
        setResultFlash(true);
        highlightTimer.current = window.setTimeout(() => setResultFlash(false), 1800);
      } catch (err) {
        if (err instanceof FaceToolError && err.code === "cancelled") {
          // A newer request took over; it runs right after this unwinds.
        } else {
          setError(err instanceof FaceToolError ? err.code : "render_failed");
          setPhase("error");
        }
      } finally {
        busyRef.current = false;
        const queued = pendingRef.current;
        pendingRef.current = null;
        if (queued) void run(queued.attrs, queued.seed);
      }
    },
    [],
  );

  // The action buttons stay enabled while a job runs (a disabled control
  // reads as broken across a ~20s wait); the guards below make a tap during
  // one a no-op instead of a second job, and the running state is signalled
  // with data-busy / aria-busy plus the visible progress bar in the viewport.
  const generate = useCallback(() => {
    if (stateRef.current === "working") return;
    void run(attrs, randomSeed());
  }, [attrs, run]);

  const randomFace = useCallback(() => {
    if (stateRef.current === "working") return;
    setAttrs(initialAttrs);
    attrsRef.current = initialAttrs;
    void run(initialAttrs, randomSeed());
  }, [initialAttrs, run]);

  const onAttrChange = useCallback(
    (id: AttrId, value: string) => {
      const next: FaceAttrs = { ...attrsRef.current, [id]: value };
      attrsRef.current = next;
      setAttrs(next);
      setFlash(id);
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setFlash(null), 1200);
      // Preset mode: with a face already drawn, a trait change redraws it
      // straight away instead of waiting for another tap on generate.
      if (autoRun && resultRef.current) void run(next, randomSeed());
    },
    [autoRun, run],
  );

  // Preset mode: the first face is drawn the moment the tool opens, so the
  // visitor sees a face straight away instead of a blank silhouette.
  useEffect(() => {
    if (autoRun) void run(attrsRef.current, randomSeed());
  }, [autoRun, run]);

  const submitSeed = useCallback(
    (event: { preventDefault(): void }) => {
      event.preventDefault();
      if (stateRef.current === "working") return;
      const seed = seedText.trim();
      if (!seed) return;
      void run(attrs, seed);
    },
    [attrs, run, seedText],
  );

  const label = (key: string) => (ui as unknown as Record<string, string>)[key] ?? key;

  const selects = (withContract: boolean, fields: readonly AttrField[] = ATTR_FIELDS): ReactNode => (
    <Fields columns={2} className="ss-attr-fields">
      {fields.map((field) => (
        <Field key={field.id} label={label(field.labelKey)} htmlFor={`${id}-${field.id}`}>
          <select
            id={`${id}-${field.id}`}
            value={attrs[field.id]}
            onChange={(event) => onAttrChange(field.id, event.target.value)}
            data-tool-input={field.id}
            data-flash={flash === field.id ? "" : undefined}
          >
            {field.options.map((pair: readonly [string, string]) => {
              const [value, labelKey] = pair;
              return (
              <option key={value} value={value}>
                {label(labelKey)}
              </option>
              );
            })}
          </select>
        </Field>
      ))}
    </Fields>
  );

  const progressLabel =
    enginePhase === "download"
      ? fill(ui.progressModel, { pct: Math.round(displayPct), mb: Math.max(1, Math.round(mb.total)) })
      : enginePhase === "engine"
        ? ui.progressEngine
        : ui.progressRender;

  const viewport = (
    <div className="ss-viewport" data-tool-output="" data-shown={state === "result" ? "face" : state} data-result-flash={resultFlash ? "" : undefined}>
      <svg className="ss-placeholder-face" viewBox="0 0 120 140" aria-hidden="true" data-visible={state === "idle" ? "" : undefined}>
        <path
          d="M60 18 C40 18 30 34 30 52 C30 66 34 74 34 84 C34 104 46 118 60 118 C74 118 86 104 86 84 C86 74 90 66 90 52 C90 34 80 18 60 18 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="47" cy="60" r="3" fill="currentColor" />
        <circle cx="73" cy="60" r="3" fill="currentColor" />
        <path d="M50 88 Q60 94 70 88" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M34 128 C44 118 50 114 60 114 C70 114 76 118 86 128" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      {state === "idle" ? <p className="ss-viewport-hint">{ui.silhouetteAlt}</p> : null}

      {state === "working" ? (
        <div className="ss-progress" data-tool-progress="">
          <p className="ss-progress-label" role="status">
            {progressLabel}
          </p>
          <div
            className="ss-progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuenow={Math.round(displayPct)}
            aria-valuemax={100}
          >
            <div className="ss-progress-bar" style={{ width: `${displayPct}%` }} />
          </div>
        </div>
      ) : null}

      {state === "error" ? (
        <div className="ss-viewport-error" role="alert">
          <p>
            {error === "download_failed"
              ? ui.errorDownload
              : error === "engine_failed"
                ? ui.errorEngine
                : ui.errorRender}
          </p>
          <button type="button" className="ss-secondary ss-compact" onClick={generate}>
            {ui.retry}
          </button>
        </div>
      ) : null}

      <canvas
        ref={canvasRef}
        className="ss-viewport-face"
        width={512}
        height={512}
        data-visible={state === "result" || state === "working" ? "" : undefined}
        aria-hidden={state === "result" ? undefined : true}
        aria-label={state === "result" ? ui.canvasAlt : undefined}
        role={state === "result" ? "img" : undefined}
      />

      {state === "result" && result ? (
        <>
          <div className="ss-viewport-meta">
            <code className="seed">{fill(ui.seedChip, { seed: result.seed })}</code>
            <span className="ss-viewport-dims">{ui.pngLabel}</span>
          </div>
          <button type="button" className="ss-download" data-jtbd-action="download" onClick={downloadFace}>
            {ui.download}
          </button>
          {/* machine-readable result data for the face shown (seed and the file it downloads as) */}
          <code className="ss-result-json">{`{"seed": ${result.seed}, "image": "ai-face-${result.seed}.png"}`}</code>
        </>
      ) : null}

      {downloadNotice ? (
        <p className="ss-viewport-note" role="status">
          {downloadNotice}
        </p>
      ) : null}
    </div>
  );

  const actions = (
    <div className="ss-controls">
      <div className="ss-actions capability-actions">
        <PrimaryAction type="button" onClick={variant === "parametric" ? generate : randomFace} aria-busy={state === "working" || undefined} data-busy={state === "working" ? "" : undefined} data-jtbd-action="generate">
          {state === "working" ? ui.working : variant === "parametric" ? ui.generate : ui.generateRandom}
        </PrimaryAction>
        {variant === "parametric" ? (
          <button type="button" className="ss-secondary" onClick={randomFace} aria-busy={state === "working" || undefined} data-jtbd-action="random">
            {ui.randomTrait}
          </button>
        ) : null}
      </div>
      <p className="ss-free-line">{ui.freeLine}</p>
    </div>
  );

  const options = (
    <>
      {variant === "random" ? selects(false) : null}
      {variant === "parametric" ? selects(false, FOLDED_FIELDS) : null}
      <form className="ss-seed-form" onSubmit={submitSeed}>
        <label htmlFor={`${id}-seed`}>{ui.seedLabel}</label>
        <div className="ss-seed-row">
          <input
            id={`${id}-seed`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={seedText}
            onChange={(event) => setSeedText(event.target.value)}
            placeholder={result?.seed ?? "123456"}
          />
          {/* type="button": Enter still submits the form; a submit button here
              makes this re-render control count as a second tool surface. */}
          <button type="button" className="ss-secondary" aria-busy={state === "working" || undefined} onClick={submitSeed}>
            {ui.makeExact}
          </button>
        </div>
      </form>
    </>
  );

  // The export-moment paywall (design.moments moment="export"): offered beside
  // the free download, never instead of it.
  const exportOffer = (
    <div className="ss-export-offer">
      <PaywallMoments>
        <OfferCard
          moment="export"
          offer={{
            id: "pro-intro",
            tierId: "pro",
            button: ui.exportOfferButton,
            terms: ui.exportOfferTerms,
            href: "/api/pay/checkout?plan=pro",
          }}
          title={ui.exportOfferTitle}
          bullets={ui.exportOfferBullets}
          workaround={ui.exportOfferWorkaround}
        />
      </PaywallMoments>
    </div>
  );

  // The result-moment paywall (design.moments moment="result"): the upgrade is
  // offered the moment the face is on screen, while the value is fresh. It
  // reuses the export offer's copy verbatim — no new numbers, reviews or
  // countdowns — and keeps its own moment, so the registry holds it alongside
  // the export card instead of displacing it.
  const resultOffer = (
    <div className="ss-result-offer">
      <PaywallMoments>
        <OfferCard
          moment="result"
          offer={{
            id: "pro-intro",
            tierId: "pro",
            button: ui.exportOfferButton,
            terms: ui.exportOfferTerms,
            href: "/api/pay/checkout?plan=pro",
          }}
          title={ui.exportOfferTitle}
          bullets={ui.exportOfferBullets}
          workaround={ui.exportOfferWorkaround}
        />
      </PaywallMoments>
    </div>
  );

  return (
    <div
      className="ss-face-tool-root"
      data-capability={capability}
      data-operation="tool-spec"
      data-state={state}
      data-error={state === "error" ? error ?? "render_failed" : undefined}
    >
      <ToolFrame
        id={id}
        label={variant === "parametric" ? ui.toolLabel : ui.randomToolLabel}
        input={
          <>
            {variant === "parametric" ? selects(true, PRIMARY_FIELDS) : null}
            {actions}
          </>
        }
        result={
          <div className="ss-result-rail">
            {viewport}
            {state === "result" && result ? (
              <>
                {resultOffer}
                {exportOffer}
              </>
            ) : null}
          </div>
        }
        options={options}
        optionsLabel={ui.moreOptions}
        state={state}
        error={error ?? undefined}
        className="ss-face-tool"
      />
    </div>
  );
}
