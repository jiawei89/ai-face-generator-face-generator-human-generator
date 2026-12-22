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

const ATTR_FIELDS = [
  { id: "sex", labelKey: "fieldSex", options: [["any", "optAny"], ["female", "optFemale"], ["male", "optMale"]] },
  { id: "age", labelKey: "fieldAge", options: [["any", "optAny"], ["young", "optYoung"], ["middle", "optMiddle"], ["old", "optOld"]] },
  { id: "ethnicity", labelKey: "fieldEthnicity", options: [["any", "optAny"], ["light", "optLight"], ["medium", "optMedium"], ["dark", "optDark"]] },
  { id: "emotion", labelKey: "fieldEmotion", options: [["any", "optAny"], ["neutral", "optNeutral"], ["smiling", "optSmiling"], ["sad", "optSad"], ["angry", "optAngry"]] },
  { id: "glasses", labelKey: "fieldGlasses", options: [["any", "optAny"], ["none", "optNoGlasses"], ["glasses", "optGlasses"]] },
  { id: "hair", labelKey: "fieldHair", options: [["any", "optAny"], ["short", "optShort"], ["long", "optLong"], ["bald", "optBald"]] },
] as const;

type AttrId = (typeof ATTR_FIELDS)[number]["id"];

const DEFAULT_ATTRS: FaceAttrs = { sex: "any", age: "any", ethnicity: "any", emotion: "any", glasses: "any", hair: "any" };

function randomSeed(): string {
  return String(100000 + Math.floor(Math.random() * 900000));
}

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_m, key: string) => String(vars[key] ?? ""));
}

type RunResult = { seed: string; bytes: number; elapsedMs: number; device: string; url: string };
type Phase = "idle" | "loading" | "working" | "done" | "error";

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
  const [enginePhase, setEnginePhase] = useState<"download" | "engine" | "render">("download");
  const [pct, setPct] = useState(0);
  const [mb, setMb] = useState<{ loaded: number; total: number }>({ loaded: 0, total: MODEL_TOTAL_MB });
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<FaceErrorCode | null>(null);
  const [flash, setFlash] = useState<AttrId | null>(null);
  const [seedText, setSeedText] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const flashTimer = useRef<number | null>(null);
  const attrsRef = useRef(initialAttrs);
  const resultRef = useRef<RunResult | null>(null);

  useEffect(() => {
    attrsRef.current = attrs;
  }, [attrs]);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  const state = phase === "idle" ? "idle" : phase === "error" ? "error" : phase === "done" ? "result" : "working";

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
    };
  }, []);

  const run = useCallback(
    async (nextAttrs: FaceAttrs, nextSeed: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setError(null);
      setResult(null);
      setSeedText("");
      setPct(0);
      setMb({ loaded: 0, total: MODEL_TOTAL_MB });
      setEnginePhase("download");
      setPhase("working");
      try {
        const out = await generateFace({
          attrs: nextAttrs,
          seed: nextSeed,
          canvas: canvasRef.current,
          onProgress: (p) => {
            setEnginePhase(p.phase);
            setPct(Math.round(p.pct));
            setMb({ loaded: p.loadedMb, total: p.totalMb });
          },
        });
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = out.url;
        setResult({ seed: out.seed, bytes: out.bytes, elapsedMs: out.elapsedMs, device: out.device, url: out.url });
        setPhase("done");
      } catch (err) {
        setError(err instanceof FaceToolError ? err.code : "render_failed");
        setPhase("error");
      } finally {
        busyRef.current = false;
      }
    },
    [],
  );

  const generate = useCallback(() => {
    void run(attrs, randomSeed());
  }, [attrs, run]);

  const randomFace = useCallback(() => {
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
      const seed = seedText.trim();
      if (!seed) return;
      void run(attrs, seed);
    },
    [attrs, run, seedText],
  );

  const label = (key: string) => (ui as unknown as Record<string, string>)[key] ?? key;

  const selects = (withContract: boolean): ReactNode => (
    <Fields columns={2} className="ss-attr-fields">
      {ATTR_FIELDS.map((field) => (
        <Field key={field.id} label={label(field.labelKey)} htmlFor={`${id}-${field.id}`}>
          <select
            id={`${id}-${field.id}`}
            value={attrs[field.id]}
            onChange={(event) => onAttrChange(field.id, event.target.value)}
            data-tool-input={withContract ? field.id : undefined}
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
      ? fill(ui.progressModel, { pct, mb: Math.max(1, Math.round(mb.total)) })
      : enginePhase === "engine"
        ? ui.progressEngine
        : ui.progressRender;

  const viewport = (
    <div className="ss-viewport" data-tool-output="" data-shown={state === "result" ? "face" : state}>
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
            aria-valuenow={enginePhase === "download" ? pct : undefined}
            aria-valuemax={100}
          >
            <div className="ss-progress-bar" style={{ width: `${pct}%` }} />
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
          <a className="ss-download" href={result.url} download={`ai-face-${result.seed}.png`} data-jtbd-action="download" onClick={() => track("export", { format: "png" })}>
            {ui.download}
          </a>
          {/* machine-readable result data for the face shown (seed and the file it downloads as) */}
          <code className="ss-result-json">{`{"seed": ${result.seed}, "image": "ai-face-${result.seed}.png"}`}</code>
        </>
      ) : null}
    </div>
  );

  const actions = (
    <div className="ss-controls">
      <div className="ss-actions capability-actions">
        <PrimaryAction type="button" onClick={variant === "parametric" ? generate : randomFace} disabled={state === "working"} data-jtbd-action="generate">
          {variant === "parametric" ? ui.generate : ui.generateRandom}
        </PrimaryAction>
        {variant === "parametric" ? (
          <button type="button" className="ss-secondary" onClick={randomFace} disabled={state === "working"} data-jtbd-action="random">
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
          <button type="button" className="ss-secondary" disabled={state === "working"} onClick={submitSeed}>
            {ui.makeExact}
          </button>
        </div>
      </form>
    </>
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
        input={actions}
        result={viewport}
        options={options}
        optionsLabel={ui.moreOptions}
        state={state}
        error={error ?? undefined}
        className="ss-face-tool"
      />
    </div>
  );
}
