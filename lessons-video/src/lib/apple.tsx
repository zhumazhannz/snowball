/**
 * Apple-keynote style engine: one idea per frame, big tight type,
 * fast zoom + blur transitions between "beats" that follow the voice-over.
 */
import React from "react";
import { AbsoluteFill, Easing, interpolate, Series, staticFile, useCurrentFrame } from "remotion";
import { Audio } from "@remotion/media";
import { FPS, SceneTiming, Word } from "./kit";

export const A = {
  black: "#000000",
  light: "#f5f5f7",
  white: "#ffffff",
  text: "#1d1d1f",
  gray: "#86868b",
  mint: "#8fd1b0",
  green: "#2e9e6b",
  deep: "#1e5c45",
  bad: "#ff6b4a",
  badDark: "#d4442a",
  amber: "#f5b544",
};
export const AFONT = '"Segoe UI Variable Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const EASE = Easing.bezier(0.16, 1, 0.3, 1); // expo-out, Apple-like
const ENTER = 11; // frames
const EXIT = 8;

/* ---------- timing helpers ---------- */
type Cue = string | number; // "word", "word#1" (n-th occurrence) or seconds
const norm = (s: string) => s.toLowerCase().replace(/[«»,.!?:;—–-]/g, "").replace(/ё/g, "е");
export const cueFrame = (s: SceneTiming, c: Cue | undefined): number => {
  if (c === undefined) return 0;
  if (typeof c === "number") return Math.round(c * FPS);
  const [w, n] = c.split("#");
  const target = norm(w);
  const hits = s.words.filter((x: Word) => norm(x.text) === target);
  const hit = hits[Number(n || 0)] ?? s.words.find((x: Word) => norm(x.text).startsWith(target));
  if (!hit) throw new Error(`cue "${c}" not found in scene ${s.id}: ${s.words.map((x) => x.text).join(" ")}`);
  return Math.round(hit.start * FPS);
};
const prog = (frame: number, start: number, dur: number) =>
  interpolate(frame, [start, start + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE });

/* ---------- beat types ---------- */
type Tone = "good" | "bad" | "accent" | "plain";
type Val = number | string;
export type Beat =
  | { t: "title"; at?: Cue; text: string; eyebrow?: string; sub?: string; grad?: boolean; size?: number }
  | { t: "num"; at?: Cue; value: number; prefix?: string; suffix?: string; label?: string; tone?: Tone; count?: boolean }
  | { t: "vs"; at?: Cue; left: { label: string; value: Val; tone?: Tone }; right: { label: string; value: Val; tone?: Tone; at?: Cue } }
  | { t: "list"; at?: Cue; title: string; items: { text: string; at: Cue }[]; tone?: Tone }
  | { t: "pile"; at?: Cue; items: { label: string; amount: number; at: Cue }[]; total?: { at: Cue; label: string } }
  | { t: "meter"; at?: Cue; title: string; stops: { value: number; at: Cue; label: string }[] }
  | { t: "bars"; at?: Cue; title: string; bars: { label: string; value: number; at: Cue }[] }
  | { t: "icon"; at?: Cue; icon: string; text: string; sub?: string }
  | { t: "warn"; at?: Cue; text: string; sub?: string }
  | { t: "formula"; at?: Cue; text: string; sub?: string }
  | { t: "cta"; at?: Cue; text: string; sub?: string };

export type SceneSpec = { id: string; dark?: boolean; beats: Beat[] };
export type LessonSpec = { n: number; title: string; scenes: SceneSpec[] };

type Ctx = { s: SceneTiming; dark: boolean; frame: number };
const fg = (c: Ctx) => (c.dark ? A.white : A.text);
const sub = (c: Ctx) => (c.dark ? "rgba(255,255,255,0.6)" : A.gray);
const toneColor = (tone: Tone | undefined, c: Ctx) =>
  tone === "good" ? (c.dark ? A.mint : A.green) : tone === "bad" ? (c.dark ? A.bad : A.badDark) : tone === "accent" ? (c.dark ? A.mint : A.deep) : fg(c);
const gradText = (c: Ctx): React.CSSProperties => ({
  backgroundImage: c.dark ? `linear-gradient(100deg, ${A.mint} 10%, #5ec6c0 55%, #b9f0d0 95%)` : `linear-gradient(100deg, ${A.deep}, ${A.green} 60%, #2fa39a)`,
  WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
});
const H: React.CSSProperties = { fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1.02, margin: 0 };
const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU");

/** Small pop-in used for items inside a beat. */
const Pop: React.FC<{ at: number; frame: number; children: React.ReactNode; style?: React.CSSProperties; dx?: number }> = ({ at, frame, children, style, dx = 0 }) => {
  const p = prog(frame, at, 10);
  return <div style={{ opacity: p, transform: `translate(${(1 - p) * dx}px, ${(1 - p) * 26}px) scale(${0.96 + p * 0.04})`, filter: `blur(${(1 - p) * 8}px)`, ...style }}>{children}</div>;
};
const Count: React.FC<{ frame: number; at: number; to: number; dur?: number }> = ({ frame, at, to, dur = 26 }) => (
  <>{fmt(interpolate(frame, [at, at + dur], [0, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }))}</>
);
const ValView: React.FC<{ v: Val; frame: number; at: number }> = ({ v, frame, at }) => (typeof v === "number" ? <><Count frame={frame} at={at} to={v} /> ₸</> : <>{v}</>);

/* ---------- beat renderers ---------- */
const BeatView: React.FC<{ b: Beat; c: Ctx; start: number }> = ({ b, c, start }) => {
  const { frame } = c;
  const center: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 28, maxWidth: 1560 };
  switch (b.t) {
    case "title":
      return (
        <div style={center}>
          {b.eyebrow && <div style={{ fontSize: 34, fontWeight: 600, color: c.dark ? A.mint : A.green, letterSpacing: "0.02em" }}>{b.eyebrow}</div>}
          <h1 style={{ ...H, fontSize: b.size ?? 132, color: fg(c), ...(b.grad ? gradText(c) : {}) }}>{b.text}</h1>
          {b.sub && <div style={{ fontSize: 46, color: sub(c), fontWeight: 500 }}>{b.sub}</div>}
        </div>
      );
    case "num":
      return (
        <div style={center}>
          <div style={{ ...H, fontSize: 210, color: toneColor(b.tone, c), fontVariantNumeric: "tabular-nums" }}>
            {b.prefix}{b.count === false ? fmt(b.value) : <Count frame={frame} at={start} to={b.value} />}{b.suffix ?? " ₸"}
          </div>
          {b.label && <div style={{ fontSize: 52, color: sub(c), fontWeight: 500 }}>{b.label}</div>}
        </div>
      );
    case "vs": {
      const rAt = cueFrame(c.s, b.right.at ?? b.at);
      const side = (x: { label: string; value: Val; tone?: Tone }, at: number) => (
        <Pop at={at} frame={frame} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
          <div style={{ fontSize: 44, color: sub(c), fontWeight: 600 }}>{x.label}</div>
          <div style={{ ...H, fontSize: typeof x.value === "number" ? 120 : 96, color: toneColor(x.tone, c), textAlign: "center" }}><ValView v={x.value} frame={frame} at={at} /></div>
        </Pop>
      );
      return (
        <div style={{ display: "flex", alignItems: "center", width: 1640, gap: 40 }}>
          {side(b.left, start)}
          <div style={{ width: 2, alignSelf: "stretch", background: c.dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.12)", opacity: prog(frame, rAt, 10) }} />
          {side(b.right, rAt)}
        </div>
      );
    }
    case "list":
      return (
        <div style={{ width: 1500, display: "flex", flexDirection: "column", gap: 34 }}>
          <h2 style={{ ...H, fontSize: 96, color: fg(c), marginBottom: 20 }}>{b.title}</h2>
          {b.items.map((it, i) => {
            const at = cueFrame(c.s, it.at);
            const on = prog(frame, at + 6, 8);
            const col = b.tone === "bad" ? (c.dark ? A.bad : A.badDark) : c.dark ? A.mint : A.green;
            return (
              <Pop key={i} at={at} frame={frame} dx={-40} style={{ display: "flex", alignItems: "center", gap: 34 }}>
                <div style={{ width: 70, height: 70, borderRadius: 35, flexShrink: 0, background: on > 0.5 ? col : "transparent", border: `4px solid ${col}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, color: c.dark ? A.black : A.white, fontWeight: 700, transform: `scale(${0.85 + on * 0.15})` }}>
                  {on > 0.5 ? (b.tone === "bad" ? "!" : "✓") : ""}
                </div>
                <div style={{ fontSize: 68, fontWeight: 600, letterSpacing: "-0.02em", color: fg(c) }}>{it.text}</div>
              </Pop>
            );
          })}
        </div>
      );
    case "pile": {
      const shown = b.items.filter((it) => frame >= cueFrame(c.s, it.at));
      const sum = shown.reduce((s, it) => s + it.amount, 0);
      const totalAt = b.total ? cueFrame(c.s, b.total.at) : Infinity;
      const big = prog(frame, totalAt, 12);
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 50 }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 22, maxWidth: 1500 }}>
            {b.items.map((it, i) => (
              <Pop key={i} at={cueFrame(c.s, it.at)} frame={frame} style={{ background: c.dark ? "rgba(255,255,255,0.08)" : A.white, borderRadius: 28, padding: "26px 40px", fontSize: 50, fontWeight: 600, color: fg(c), boxShadow: c.dark ? "none" : "0 10px 30px rgba(0,0,0,0.06)" }}>
                {it.label} <span style={{ color: sub(c), fontWeight: 500 }}>{fmt(it.amount)} ₸</span>
              </Pop>
            ))}
          </div>
          <div style={{ ...H, fontSize: 150 + big * 70, color: big > 0 ? (c.dark ? A.bad : A.badDark) : fg(c), fontVariantNumeric: "tabular-nums" }}>{fmt(sum)} ₸</div>
          {b.total && <div style={{ fontSize: 52, color: sub(c), opacity: big }}>{b.total.label}</div>}
        </div>
      );
    }
    case "meter": {
      let v = 0, label = "";
      b.stops.forEach((st, i) => {
        const at = cueFrame(c.s, st.at);
        const prev = i ? b.stops[i - 1].value : 0;
        if (frame >= at - 2) { v = interpolate(frame, [at, at + 14], [prev, st.value], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE }); label = st.label; }
      });
      const zoneCol = v < 20 ? (c.dark ? A.mint : A.green) : v < 30 ? A.amber : c.dark ? A.bad : A.badDark;
      const W = 1500, max = 50;
      return (
        <div style={{ width: W, display: "flex", flexDirection: "column", gap: 40 }}>
          <h2 style={{ ...H, fontSize: 84, color: fg(c), textAlign: "center" }}>{b.title}</h2>
          <div style={{ ...H, fontSize: 200, color: zoneCol, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{Math.round(v)}%</div>
          <div style={{ position: "relative", height: 34, borderRadius: 17, overflow: "hidden", display: "flex" }}>
            <div style={{ width: `${(20 / max) * 100}%`, background: c.dark ? A.mint : A.green, opacity: 0.85 }} />
            <div style={{ width: `${(10 / max) * 100}%`, background: A.amber, opacity: 0.85 }} />
            <div style={{ flex: 1, background: c.dark ? A.bad : A.badDark, opacity: 0.85 }} />
          </div>
          <div style={{ position: "relative", height: 70 }}>
            <div style={{ position: "absolute", left: `${(Math.min(v, max) / max) * 100}%`, transform: "translateX(-50%)", top: -56, width: 6, height: 70, background: fg(c), borderRadius: 3 }} />
            <div style={{ position: "absolute", left: 0, right: 0, top: 10, textAlign: "center", fontSize: 54, fontWeight: 600, color: zoneCol }}>{label}</div>
          </div>
        </div>
      );
    }
    case "bars":
      return (
        <div style={{ width: 1500, display: "flex", flexDirection: "column", gap: 40 }}>
          <h2 style={{ ...H, fontSize: 96, color: fg(c) }}>{b.title}</h2>
          {b.bars.map((x, i) => {
            const at = cueFrame(c.s, x.at), p = prog(frame, at, 16);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 30, opacity: Math.min(1, p * 2) }}>
                <div style={{ width: 330, fontSize: 52, fontWeight: 600, color: fg(c) }}>{x.label}</div>
                <div style={{ flex: 1, height: 74, borderRadius: 18, background: c.dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${x.value * p}%`, borderRadius: 18, backgroundImage: `linear-gradient(90deg, ${A.deep}, ${A.mint})` }} />
                </div>
                <div style={{ width: 160, textAlign: "right", fontSize: 64, fontWeight: 700, color: fg(c), fontVariantNumeric: "tabular-nums" }}>{Math.round(x.value * p)}%</div>
              </div>
            );
          })}
        </div>
      );
    case "icon":
      return (
        <div style={center}>
          <div style={{ fontSize: 230, lineHeight: 1, fontFamily: '"Segoe UI Emoji", "Apple Color Emoji", sans-serif', transform: `scale(${0.6 + prog(frame, start, 16) * 0.4}) rotate(${(1 - prog(frame, start, 16)) * -12}deg)` }}>{b.icon}</div>
          <h1 style={{ ...H, fontSize: 116, color: fg(c) }}>{b.text}</h1>
          {b.sub && <div style={{ fontSize: 46, color: sub(c) }}>{b.sub}</div>}
        </div>
      );
    case "warn":
      return (
        <div style={{ ...center, background: c.dark ? "rgba(255,107,74,0.12)" : "rgba(212,68,42,0.08)", border: `3px solid ${c.dark ? A.bad : A.badDark}`, borderRadius: 48, padding: "70px 90px" }}>
          <div style={{ fontSize: 90, lineHeight: 1 }}>⛔</div>
          <h1 style={{ ...H, fontSize: 104, color: c.dark ? A.bad : A.badDark }}>{b.text}</h1>
          {b.sub && <div style={{ fontSize: 46, color: sub(c) }}>{b.sub}</div>}
        </div>
      );
    case "formula":
      return (
        <div style={center}>
          <div style={{ fontFamily: '"Cascadia Code", Consolas, monospace', fontSize: 104, fontWeight: 600, color: fg(c), background: c.dark ? "rgba(255,255,255,0.07)" : A.white, padding: "40px 70px", borderRadius: 32 }}>{b.text}</div>
          {b.sub && <div style={{ fontSize: 50, color: sub(c) }}>{b.sub}</div>}
        </div>
      );
    case "cta":
      return (
        <div style={center}>
          <div style={{ display: "flex", alignItems: "center", gap: 22, fontSize: 44, fontWeight: 600, color: sub(c) }}>
            <span style={{ width: 30, height: 30, borderRadius: 15, background: A.mint, display: "inline-block" }} /> Snowball
          </div>
          <h1 style={{ ...H, fontSize: 120, ...gradText(c) }}>{b.text}</h1>
          {b.sub && <div style={{ fontSize: 46, color: sub(c) }}>{b.sub}</div>}
        </div>
      );
  }
};

/* ---------- beat layer with enter/exit ---------- */
const Layer: React.FC<{ children: React.ReactNode; enter: number; exit: number }> = ({ children, enter, exit }) => (
  <AbsoluteFill style={{
    justifyContent: "center", alignItems: "center", paddingBottom: 60,
    opacity: enter * (1 - exit),
    transform: `scale(${(0.9 + enter * 0.1) * (1 + exit * 0.08)}) translateY(${(1 - enter) * 40}px)`,
    filter: `blur(${(1 - enter) * 18 + exit * 14}px)`,
  }}>{children}</AbsoluteFill>
);

export const SceneView: React.FC<{ spec: SceneSpec; s: SceneTiming; dark: boolean; frames: number }> = ({ spec, s, dark, frames }) => {
  const frame = useCurrentFrame();
  const c: Ctx = { s, dark, frame };
  const starts = spec.beats.map((b, i) => (i === 0 ? Math.min(cueFrame(s, b.at), 0) : cueFrame(s, b.at) - 3));
  let cur = 0;
  starts.forEach((st, i) => { if (frame >= st) cur = i; });
  // whole-scene zoom-through in/out
  const sIn = prog(frame, 0, 9), sOut = prog(frame, frames - 7, 7);
  return (
    <AbsoluteFill style={{ background: dark ? A.black : A.light, overflow: "hidden" }}>
      {dark && <Glow frame={frame} />}
      <AbsoluteFill style={{ transform: `scale(${(1.12 - sIn * 0.12) * (1 - sOut * 0.06)})`, filter: `blur(${(1 - sIn) * 22 + sOut * 16}px)`, opacity: sIn * (1 - sOut) }}>
        {spec.beats.map((b, i) => {
          if (i !== cur && i !== cur - 1) return null;
          const enter = i === 0 ? 1 : prog(frame, starts[i], ENTER);
          const exit = i === cur - 1 ? prog(frame, starts[cur], EXIT) : 0;
          if (exit >= 1) return null;
          return <Layer key={i} enter={enter} exit={exit}><BeatView b={b} c={c} start={Math.max(starts[i], 0)} /></Layer>;
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Glow: React.FC<{ frame: number }> = ({ frame }) => {
  const x = 50 + Math.sin(frame / 70) * 18, y = 40 + Math.cos(frame / 90) * 14;
  return <AbsoluteFill style={{ background: `radial-gradient(900px 600px at ${x}% ${y}%, rgba(46,158,107,0.28), transparent 70%)` }} />;
};

/* ---------- captions ---------- */
const CaptionBar: React.FC<{ s: SceneTiming; dark: boolean }> = ({ s, dark }) => {
  const t = useCurrentFrame() / FPS;
  const chunks: Word[][] = [];
  let cur: Word[] = [];
  s.words.forEach((w, i) => {
    cur.push(w);
    const next = s.words[i + 1];
    if (cur.length >= 7 || !next || next.start - w.end > 0.3) { chunks.push(cur); cur = []; }
  });
  const chunk = chunks.find((ch) => t >= ch[0].start - 0.05 && t <= ch[ch.length - 1].end + 0.35);
  if (!chunk) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 56, display: "flex", justifyContent: "center" }}>
      <div style={{ background: dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.72)", backdropFilter: "blur(20px)", borderRadius: 40, padding: "12px 30px", fontSize: 34, fontWeight: 500, maxWidth: 1500, textAlign: "center" }}>
        {chunk.map((w, i) => <span key={i} style={{ color: t >= w.start ? A.white : "rgba(255,255,255,0.5)" }}>{w.text} </span>)}
      </div>
    </div>
  );
};

/* ---------- whole lesson ---------- */
export const sceneLen = (s: SceneTiming) => Math.ceil((s.speech + 0.7) * FPS);
export const lessonLen = (scenes: SceneTiming[]) => scenes.reduce((n, s) => n + sceneLen(s), 0);

export const LessonVideo: React.FC<{ spec: LessonSpec; timing: { scenes: SceneTiming[] } }> = ({ spec, timing }) => {
  const frame = useCurrentFrame();
  const total = lessonLen(timing.scenes);
  return (
    <AbsoluteFill style={{ fontFamily: AFONT, background: A.black }}>
      <Series>
        {spec.scenes.map((sc, i) => {
          const s = timing.scenes.find((x) => x.id === sc.id);
          if (!s) throw new Error(`no timing for scene ${sc.id}`);
          const dark = sc.dark ?? i % 2 === 0;
          return (
            <Series.Sequence key={sc.id} name={sc.id} durationInFrames={sceneLen(s)}>
              <SceneView spec={sc} s={s} dark={dark} frames={sceneLen(s)} />
              <Audio src={staticFile(s.audio)} />
              <CaptionBar s={s} dark={dark} />
            </Series.Sequence>
          );
        })}
      </Series>
      <div style={{ position: "absolute", left: 0, top: 0, height: 6, width: `${(frame / total) * 100}%`, backgroundImage: `linear-gradient(90deg, ${A.deep}, ${A.mint})` }} />
      <div style={{ position: "absolute", left: 70, top: 44, fontSize: 26, fontWeight: 600, color: "rgba(140,140,145,0.9)", display: "flex", gap: 12, alignItems: "center" }}>
        <span style={{ width: 14, height: 14, borderRadius: 7, background: A.mint, display: "inline-block" }} /> Snowball · Урок {spec.n}
      </div>
    </AbsoluteFill>
  );
};
