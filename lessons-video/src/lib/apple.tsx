/**
 * Apple-keynote style engine: one idea per frame, big tight type,
 * smooth spring transitions between "beats" that follow the voice-over,
 * floating illustrations, ambient background and sound effects.
 */
import React from "react";
import { AbsoluteFill, Easing, interpolate, Sequence, Series, spring, staticFile, useCurrentFrame } from "remotion";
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
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const EASE = Easing.bezier(0.16, 1, 0.3, 1); // expo-out, Apple-like
const EXIT = 12; // frames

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
/** Smooth spring 0→1 starting at `at`; lower damping = more bounce. */
const sp = (frame: number, at: number, damping = 18, mass = 0.8) =>
  spring({ frame: frame - at, fps: FPS, config: { damping, mass, stiffness: 120 } });
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/* ---------- beat types ---------- */
type Tone = "good" | "bad" | "accent" | "plain";
type Val = number | string;
export type Beat = (
  | { t: "title"; at?: Cue; text: string; eyebrow?: string; sub?: string; grad?: boolean; size?: number }
  | { t: "num"; at?: Cue; value: number; prefix?: string; suffix?: string; label?: string; tone?: Tone; count?: boolean }
  | { t: "vs"; at?: Cue; left: { label: string; value: Val; tone?: Tone; img?: string }; right: { label: string; value: Val; tone?: Tone; at?: Cue; img?: string } }
  | { t: "list"; at?: Cue; title: string; items: { text: string; at: Cue; img?: string }[]; tone?: Tone }
  | { t: "pile"; at?: Cue; items: { label: string; amount: number; at: Cue; img?: string }[]; total?: { at: Cue; label: string } }
  | { t: "meter"; at?: Cue; title: string; stops: { value: number; at: Cue; label: string }[] }
  | { t: "bars"; at?: Cue; title: string; bars: { label: string; value: number; at: Cue; img?: string }[] }
  | { t: "icon"; at?: Cue; icon: string; text: string; sub?: string }
  | { t: "warn"; at?: Cue; text: string; sub?: string }
  | { t: "formula"; at?: Cue; text: string; sub?: string }
  | { t: "cta"; at?: Cue; text: string; sub?: string }
) & { img?: string };

/** `deco`: emoji illustrations floating around the edges of the scene. */
export type SceneSpec = { id: string; dark?: boolean; deco?: string[]; beats: Beat[] };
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
const H: React.CSSProperties = { fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1.06, margin: 0 };
const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU");

/* ---------- small animated pieces ---------- */
/** Item that springs up into place. */
const Pop: React.FC<{ at: number; frame: number; children: React.ReactNode; style?: React.CSSProperties; dx?: number; dy?: number; bounce?: boolean }> = ({ at, frame, children, style, dx = 0, dy = 34, bounce }) => {
  const p = sp(frame, at, bounce ? 10 : 16);
  const o = clamp01(p * 1.6);
  return <div style={{ opacity: o, transform: `translate(${(1 - p) * dx}px, ${(1 - p) * dy}px) scale(${0.9 + p * 0.1})`, filter: `blur(${(1 - o) * 6}px)`, ...style }}>{children}</div>;
};
const Count: React.FC<{ frame: number; at: number; to: number; dur?: number }> = ({ frame, at, to, dur = 26 }) => (
  <>{fmt(interpolate(frame, [at, at + dur], [0, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }))}</>
);
const ValView: React.FC<{ v: Val; frame: number; at: number }> = ({ v, frame, at }) => (typeof v === "number" ? <><Count frame={frame} at={at} to={v} /> ₸</> : <>{v}</>);

/** Emoji illustration: pops in with a bounce, then floats gently. */
const Art: React.FC<{ e: string; at: number; frame: number; size?: number; glow?: boolean; c: Ctx; phase?: number }> = ({ e, at, frame, size = 200, glow = true, c, phase = 0 }) => {
  const p = sp(frame, at, 9, 0.7);
  const t = frame - at;
  const bob = Math.sin((t + phase) / 18) * 10 * clamp01(p);
  const rot = (1 - p) * -18 + Math.sin((t + phase) / 26) * 3;
  return (
    <div style={{ position: "relative", width: size * 1.3, height: size * 1.2, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {glow && <div style={{ position: "absolute", width: size * 1.25, height: size * 1.25, borderRadius: "50%", background: `radial-gradient(circle, ${c.dark ? "rgba(143,209,176,0.32)" : "rgba(46,158,107,0.16)"} 0%, transparent 68%)`, transform: `scale(${0.4 + p * 0.6 + Math.sin(t / 22) * 0.04})`, opacity: clamp01(p) }} />}
      <div style={{ fontFamily: EMOJI, fontSize: size, lineHeight: 1, opacity: clamp01(p * 2), transform: `translateY(${bob}px) scale(${Math.max(0, p)}) rotate(${rot}deg)`, filter: `drop-shadow(0 ${size * 0.08}px ${size * 0.1}px rgba(0,0,0,${c.dark ? 0.5 : 0.18}))` }}>{e}</div>
    </div>
  );
};

/** Headline whose words rise one after another. */
const Words: React.FC<{ text: string; at: number; frame: number; style: React.CSSProperties; grad?: React.CSSProperties }> = ({ text, at, frame, style, grad }) => {
  const words = text.split(" ");
  return (
    <h1 style={{ ...H, ...style, display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: "0.26em" }}>
      {words.map((w, i) => {
        const p = sp(frame, at + i * 3, 15);
        const o = clamp01(p * 1.5);
        return <span key={i} style={{ display: "inline-block", opacity: o, transform: `translateY(${(1 - p) * 0.45}em) rotate(${(1 - p) * 4}deg)`, filter: `blur(${(1 - o) * 8}px)`, ...grad }}>{w}</span>;
      })}
    </h1>
  );
};

/* ---------- beat renderers ---------- */
const BeatView: React.FC<{ b: Beat; c: Ctx; start: number }> = ({ b, c, start }) => {
  const { frame } = c;
  const center: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 26, maxWidth: 1500 };
  const img = b.img ? <Art e={b.img} at={start + 2} frame={frame} size={170} c={c} /> : null;
  switch (b.t) {
    case "title":
      return (
        <div style={center}>
          {img}
          {b.eyebrow && <Pop at={start} frame={frame}><div style={{ fontSize: 34, fontWeight: 600, color: c.dark ? A.mint : A.green, letterSpacing: "0.02em" }}>{b.eyebrow}</div></Pop>}
          <Words text={b.text} at={start + 2} frame={frame} style={{ fontSize: (b.size ?? 132) * (img ? 0.88 : 1), color: fg(c) }} grad={b.grad ? gradText(c) : undefined} />
          {b.sub && <Pop at={start + 10} frame={frame}><div style={{ fontSize: 46, color: sub(c), fontWeight: 500 }}>{b.sub}</div></Pop>}
        </div>
      );
    case "num": {
      const p = sp(frame, start, 9);
      const land = start + 26;
      const ring = prog(frame, land, 24);
      const col = toneColor(b.tone, c);
      return (
        <div style={center}>
          {img}
          <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "absolute", width: 600, height: 600, borderRadius: "50%", border: `6px solid ${col}`, opacity: (1 - ring) * 0.5 * (frame >= land ? 1 : 0), transform: `scale(${0.4 + ring * 1.1})` }} />
            <div style={{ ...H, fontSize: img ? 180 : 210, color: col, fontVariantNumeric: "tabular-nums", transform: `scale(${0.6 + p * 0.4})`, opacity: clamp01(p * 2) }}>
              {b.prefix}{b.count === false ? fmt(b.value) : <Count frame={frame} at={start} to={b.value} />}{b.suffix ?? " ₸"}
            </div>
          </div>
          {b.label && <Pop at={start + 8} frame={frame}><div style={{ fontSize: 52, color: sub(c), fontWeight: 500 }}>{b.label}</div></Pop>}
        </div>
      );
    }
    case "vs": {
      const rAt = cueFrame(c.s, b.right.at ?? b.at);
      const side = (x: { label: string; value: Val; tone?: Tone; img?: string }, at: number, dx: number) => (
        <Pop at={at} frame={frame} dx={dx} dy={20} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          {x.img && <Art e={x.img} at={at + 2} frame={frame} size={140} c={c} />}
          <div style={{ fontSize: 44, color: sub(c), fontWeight: 600 }}>{x.label}</div>
          <div style={{ ...H, fontSize: typeof x.value === "number" ? 120 : 96, color: toneColor(x.tone, c), textAlign: "center" }}><ValView v={x.value} frame={frame} at={at} /></div>
        </Pop>
      );
      const line = sp(frame, rAt, 20);
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
          {img}
          <div style={{ display: "flex", alignItems: "center", width: 1640, gap: 40 }}>
            {side(b.left, start, -80)}
            <div style={{ width: 3, alignSelf: "stretch", borderRadius: 2, background: c.dark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.14)", transform: `scaleY(${line})` }} />
            {side(b.right, rAt, 80)}
          </div>
        </div>
      );
    }
    case "list":
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          {b.img && <Art e={b.img} at={start + 2} frame={frame} size={220} c={c} />}
          <div style={{ width: b.img ? 1180 : 1500, display: "flex", flexDirection: "column", gap: 32 }}>
            <Words text={b.title} at={start} frame={frame} style={{ fontSize: 92, color: fg(c), marginBottom: 18, justifyContent: "flex-start" }} />
            {b.items.map((it, i) => {
              const at = cueFrame(c.s, it.at);
              const on = sp(frame, at + 5, 9);
              const col = b.tone === "bad" ? (c.dark ? A.bad : A.badDark) : c.dark ? A.mint : A.green;
              return (
                <Pop key={i} at={at} frame={frame} dx={-70} dy={0} style={{ display: "flex", alignItems: "center", gap: 30 }}>
                  <div style={{ width: 70, height: 70, borderRadius: 35, flexShrink: 0, background: on > 0.5 ? col : "transparent", border: `4px solid ${col}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, color: c.dark ? A.black : A.white, fontWeight: 700, transform: `scale(${0.7 + on * 0.3})` }}>
                    {on > 0.5 ? (b.tone === "bad" ? "!" : "✓") : ""}
                  </div>
                  {it.img && <span style={{ fontFamily: EMOJI, fontSize: 62 }}>{it.img}</span>}
                  <div style={{ fontSize: 64, fontWeight: 600, letterSpacing: "-0.02em", color: fg(c) }}>{it.text}</div>
                </Pop>
              );
            })}
          </div>
        </div>
      );
    case "pile": {
      const shown = b.items.filter((it) => frame >= cueFrame(c.s, it.at));
      const sum = shown.reduce((s, it) => s + it.amount, 0);
      const totalAt = b.total ? cueFrame(c.s, b.total.at) : Infinity;
      const big = sp(frame, totalAt, 10);
      const shake = frame >= totalAt ? Math.sin((frame - totalAt) * 1.9) * 10 * Math.exp(-(frame - totalAt) / 7) : 0;
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 46 }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 22, maxWidth: 1560 }}>
            {b.items.map((it, i) => (
              <Pop key={i} at={cueFrame(c.s, it.at)} frame={frame} dy={-120} bounce style={{ background: c.dark ? "rgba(255,255,255,0.09)" : A.white, borderRadius: 28, padding: "22px 36px", fontSize: 48, fontWeight: 600, color: fg(c), boxShadow: c.dark ? "0 0 0 1px rgba(255,255,255,0.08)" : "0 12px 34px rgba(0,0,0,0.08)", display: "flex", alignItems: "center", gap: 16 }}>
                {it.img && <span style={{ fontFamily: EMOJI, fontSize: 60 }}>{it.img}</span>}
                {it.label} <span style={{ color: sub(c), fontWeight: 500 }}>{fmt(it.amount)} ₸</span>
              </Pop>
            ))}
          </div>
          <div style={{ ...H, fontSize: 150 + big * 70, color: big > 0.05 ? (c.dark ? A.bad : A.badDark) : fg(c), fontVariantNumeric: "tabular-nums", transform: `translateX(${shake}px)` }}>{fmt(sum)} ₸</div>
          {b.total && <div style={{ fontSize: 52, color: sub(c), opacity: clamp01(big) }}>{b.total.label}</div>}
        </div>
      );
    }
    case "meter": {
      let v = 0, label = "", lAt = start;
      b.stops.forEach((st, i) => {
        const at = cueFrame(c.s, st.at);
        const prev = i ? b.stops[i - 1].value : 0;
        if (frame >= at - 2) { v = prev + (st.value - prev) * sp(frame, at, 14); label = st.label; lAt = at; }
      });
      const zoneCol = v < 20 ? (c.dark ? A.mint : A.green) : v < 30 ? A.amber : c.dark ? A.bad : A.badDark;
      const W = 1500, max = 50;
      return (
        <div style={{ width: W, display: "flex", flexDirection: "column", gap: 40 }}>
          <Words text={b.title} at={start} frame={frame} style={{ fontSize: 84, color: fg(c) }} />
          <div style={{ ...H, fontSize: 200, color: zoneCol, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{Math.round(v)}%</div>
          <div style={{ position: "relative", height: 34, borderRadius: 17, overflow: "hidden", display: "flex", transform: `scaleX(${sp(frame, start, 20)})` }}>
            <div style={{ width: `${(20 / max) * 100}%`, background: c.dark ? A.mint : A.green, opacity: 0.85 }} />
            <div style={{ width: `${(10 / max) * 100}%`, background: A.amber, opacity: 0.85 }} />
            <div style={{ flex: 1, background: c.dark ? A.bad : A.badDark, opacity: 0.85 }} />
          </div>
          <div style={{ position: "relative", height: 70 }}>
            <div style={{ position: "absolute", left: `${(Math.min(v, max) / max) * 100}%`, transform: "translateX(-50%)", top: -56, width: 6, height: 70, background: fg(c), borderRadius: 3 }} />
            <Pop key={label} at={lAt} frame={frame} style={{ position: "absolute", left: 0, right: 0, top: 10, textAlign: "center", fontSize: 54, fontWeight: 600, color: zoneCol }}>{label}</Pop>
          </div>
        </div>
      );
    }
    case "bars":
      return (
        <div style={{ width: 1500, display: "flex", flexDirection: "column", gap: 40 }}>
          <Words text={b.title} at={start} frame={frame} style={{ fontSize: 92, color: fg(c), justifyContent: "flex-start" }} />
          {b.bars.map((x, i) => {
            const at = cueFrame(c.s, x.at), p = sp(frame, at, 16);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 30, opacity: clamp01(p * 2) }}>
                <div style={{ width: 400, fontSize: 52, fontWeight: 600, color: fg(c), display: "flex", alignItems: "center", gap: 14 }}>
                  {x.img && <span style={{ fontFamily: EMOJI, fontSize: 56 }}>{x.img}</span>}{x.label}
                </div>
                <div style={{ flex: 1, height: 74, borderRadius: 18, background: c.dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${x.value * p}%`, borderRadius: 18, backgroundImage: `linear-gradient(90deg, ${A.deep}, ${A.mint})` }} />
                </div>
                <div style={{ width: 160, textAlign: "right", fontSize: 64, fontWeight: 700, color: fg(c), fontVariantNumeric: "tabular-nums" }}>{Math.round(x.value * Math.min(p, 1))}%</div>
              </div>
            );
          })}
        </div>
      );
    case "icon":
      return (
        <div style={center}>
          <Art e={b.icon} at={start} frame={frame} size={230} c={c} />
          <Words text={b.text} at={start + 5} frame={frame} style={{ fontSize: 112, color: fg(c) }} />
          {b.sub && <Pop at={start + 12} frame={frame}><div style={{ fontSize: 46, color: sub(c) }}>{b.sub}</div></Pop>}
        </div>
      );
    case "warn": {
      const p = sp(frame, start, 11);
      const shake = Math.sin((frame - start) * 2.2) * 16 * Math.exp(-Math.max(0, frame - start - 6) / 6) * (frame > start + 4 ? 1 : 0);
      const pulse = 0.5 + 0.5 * Math.sin((frame - start) / 6);
      return (
        <div style={{ ...center, background: c.dark ? "rgba(255,107,74,0.12)" : "rgba(212,68,42,0.08)", border: `3px solid ${c.dark ? A.bad : A.badDark}`, borderRadius: 48, padding: "64px 90px", transform: `translateX(${shake}px) scale(${0.85 + p * 0.15})`, opacity: clamp01(p * 2), boxShadow: `0 0 ${40 + pulse * 40}px rgba(255,107,74,${0.15 + pulse * 0.15})` }}>
          <div style={{ fontFamily: EMOJI, fontSize: 110, lineHeight: 1, transform: `scale(${1 + pulse * 0.06})` }}>{b.img ?? "⛔"}</div>
          <h1 style={{ ...H, fontSize: 100, color: c.dark ? A.bad : A.badDark }}>{b.text}</h1>
          {b.sub && <div style={{ fontSize: 46, color: sub(c) }}>{b.sub}</div>}
        </div>
      );
    }
    case "formula": {
      const chars = Math.round(interpolate(frame, [start + 2, start + 2 + b.text.length * 1.6], [0, b.text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
      const caret = (frame - start) % 16 < 9 && chars < b.text.length;
      return (
        <div style={center}>
          {img}
          <Pop at={start} frame={frame}>
            <div style={{ fontFamily: '"Cascadia Code", Consolas, monospace', fontSize: 100, fontWeight: 600, color: fg(c), background: c.dark ? "rgba(255,255,255,0.07)" : A.white, padding: "40px 70px", borderRadius: 32, boxShadow: c.dark ? "none" : "0 14px 40px rgba(0,0,0,0.07)", whiteSpace: "pre" }}>
              {b.text.slice(0, chars)}<span style={{ color: A.mint, opacity: caret ? 1 : 0, marginLeft: "-0.3em", marginRight: "-0.3em" }}>|</span><span style={{ opacity: 0 }}>{b.text.slice(chars)}</span>
            </div>
          </Pop>
          {b.sub && <Pop at={start + 14} frame={frame}><div style={{ fontSize: 50, color: sub(c) }}>{b.sub}</div></Pop>}
        </div>
      );
    }
    case "cta": {
      const p = sp(frame, start, 12);
      const shine = interpolate((frame - start - 12) % 70, [0, 26], [-30, 130], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      return (
        <div style={center}>
          {img}
          <Pop at={start} frame={frame}>
            <div style={{ display: "flex", alignItems: "center", gap: 22, fontSize: 44, fontWeight: 600, color: sub(c) }}>
              <span style={{ width: 30, height: 30, borderRadius: 15, background: A.mint, display: "inline-block" }} /> Snowball
            </div>
          </Pop>
          <div style={{ position: "relative", padding: "30px 70px", borderRadius: 999, border: `3px solid ${c.dark ? "rgba(143,209,176,0.5)" : "rgba(46,158,107,0.35)"}`, background: c.dark ? "rgba(143,209,176,0.08)" : "rgba(46,158,107,0.06)", overflow: "hidden", transform: `scale(${0.8 + p * 0.2})`, opacity: clamp01(p * 2) }}>
            <div style={{ position: "absolute", top: 0, bottom: 0, left: `${shine}%`, width: "18%", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)", transform: "skewX(-20deg)" }} />
            <h1 style={{ ...H, fontSize: 112, ...gradText(c) }}>{b.text}</h1>
          </div>
          {b.sub && <Pop at={start + 10} frame={frame}><div style={{ fontSize: 46, color: sub(c) }}>{b.sub}</div></Pop>}
        </div>
      );
    }
  }
};

/* ---------- beat layer with enter/exit ---------- */
const Layer: React.FC<{ children: React.ReactNode; enter: number; exit: number; drift: number }> = ({ children, enter, exit, drift }) => (
  <AbsoluteFill style={{
    justifyContent: "center", alignItems: "center", paddingBottom: 70,
    opacity: clamp01(enter * 1.4) * (1 - exit),
    transform: `translateY(${(1 - enter) * 70 - exit * 60}px) scale(${(0.94 + enter * 0.06) * (1 + drift * 0.03) * (1 - exit * 0.04)})`,
    filter: `blur(${clamp01(1 - enter) * 10 + exit * 10}px)`,
  }}>{children}</AbsoluteFill>
);

export const beatStarts = (spec: SceneSpec, s: SceneTiming) =>
  spec.beats.map((b, i) => (i === 0 ? Math.min(cueFrame(s, b.at), 0) : cueFrame(s, b.at) - 4));

export const SceneView: React.FC<{ spec: SceneSpec; s: SceneTiming; dark: boolean; frames: number }> = ({ spec, s, dark, frames }) => {
  const frame = useCurrentFrame();
  const c: Ctx = { s, dark, frame };
  const starts = beatStarts(spec, s);
  let cur = 0;
  starts.forEach((st, i) => { if (frame >= st) cur = i; });
  const sIn = sp(frame, 0, 20), sOut = prog(frame, frames - 9, 9);
  return (
    <AbsoluteFill style={{ background: dark ? A.black : A.light, overflow: "hidden" }}>
      <Ambient frame={frame} dark={dark} />
      {spec.deco && <Deco items={spec.deco} c={c} frames={frames} />}
      <AbsoluteFill style={{ transform: `scale(${(1.06 - sIn * 0.06) * (1 - sOut * 0.05)})`, filter: `blur(${clamp01(1 - sIn) * 14 + sOut * 12}px)`, opacity: clamp01(sIn * 1.3) * (1 - sOut) }}>
        {spec.beats.map((b, i) => {
          if (i !== cur && i !== cur - 1) return null;
          const enter = i === 0 ? 1 : sp(frame, starts[i], 17);
          const exit = i === cur - 1 ? prog(frame, starts[cur], EXIT) : 0;
          if (exit >= 1) return null;
          const end = i < starts.length - 1 ? starts[i + 1] : frames;
          const drift = clamp01((frame - starts[i]) / Math.max(30, end - starts[i]));
          return <Layer key={i} enter={enter} exit={exit} drift={drift}><BeatView b={b} c={c} start={Math.max(starts[i], 0)} /></Layer>;
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- background: glow, drifting bokeh, floating illustrations ---------- */
const BOKEH = Array.from({ length: 16 }, (_, i) => ({
  x: (i * 61.8) % 100, y: (i * 37.3 + 13) % 100, r: 30 + ((i * 47) % 90), sp: 0.04 + ((i * 13) % 7) / 100, ph: i * 1.7,
}));
const Ambient: React.FC<{ frame: number; dark: boolean }> = ({ frame, dark }) => {
  const x = 50 + Math.sin(frame / 70) * 18, y = 40 + Math.cos(frame / 90) * 14;
  const x2 = 50 - Math.sin(frame / 80) * 26, y2 = 65 + Math.sin(frame / 60) * 12;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{
        background: dark
          ? `radial-gradient(900px 600px at ${x}% ${y}%, rgba(46,158,107,0.30), transparent 70%), radial-gradient(700px 500px at ${x2}% ${y2}%, rgba(94,198,192,0.14), transparent 70%)`
          : `radial-gradient(900px 640px at ${x}% ${y}%, rgba(143,209,176,0.30), transparent 70%), radial-gradient(760px 520px at ${x2}% ${y2}%, rgba(245,181,68,0.12), transparent 70%)`,
      }} />
      {BOKEH.map((b, i) => {
        const yy = ((b.y - frame * b.sp + 200) % 120) - 10;
        const xx = b.x + Math.sin(frame / 50 + b.ph) * 2;
        return <div key={i} style={{ position: "absolute", left: `${xx}%`, top: `${yy}%`, width: b.r, height: b.r, borderRadius: "50%", background: dark ? "rgba(143,209,176,0.10)" : "rgba(46,158,107,0.07)", filter: `blur(${b.r / 6}px)` }} />;
      })}
    </AbsoluteFill>
  );
};

const SLOTS = [
  { x: 7, y: 24, s: 120, d: 0 }, { x: 92, y: 20, s: 104, d: 1 }, { x: 5, y: 70, s: 96, d: 1 },
  { x: 93, y: 68, s: 124, d: 0 }, { x: 17, y: 88, s: 78, d: 2 }, { x: 82, y: 88, s: 80, d: 2 },
];
const Deco: React.FC<{ items: string[]; c: Ctx; frames: number }> = ({ items, c, frames }) => {
  const { frame } = c;
  const out = prog(frame, frames - 10, 10);
  return (
    <AbsoluteFill>
      {items.slice(0, SLOTS.length).map((e, i) => {
        const sl = SLOTS[i];
        const p = sp(frame, 4 + i * 5, 11);
        const yy = Math.sin(frame / (34 + i * 5) + i) * 14 - frame * 0.06 * (sl.d + 1);
        const rot = Math.sin(frame / (46 + i * 7) + i * 2) * 10;
        return (
          <div key={i} style={{ position: "absolute", left: `${sl.x}%`, top: `${sl.y}%`, transform: `translate(-50%, -50%) translateY(${yy}px) scale(${Math.max(0, p) * (1 - out * 0.3)}) rotate(${rot}deg)`, fontFamily: EMOJI, fontSize: sl.s, lineHeight: 1, opacity: clamp01(p) * (1 - out) * (sl.d === 2 ? 0.55 : 0.9), filter: `blur(${sl.d === 2 ? 3 : 0}px) drop-shadow(0 10px 14px rgba(0,0,0,${c.dark ? 0.45 : 0.15}))` }}>{e}</div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------- captions ---------- */
const CaptionBar: React.FC<{ s: SceneTiming; dark: boolean }> = ({ s, dark }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const chunks: Word[][] = [];
  let cur: Word[] = [];
  s.words.forEach((w, i) => {
    cur.push(w);
    const next = s.words[i + 1];
    if (cur.length >= 7 || !next || next.start - w.end > 0.3) { chunks.push(cur); cur = []; }
  });
  const chunk = chunks.find((ch) => t >= ch[0].start - 0.05 && t <= ch[ch.length - 1].end + 0.35);
  if (!chunk) return null;
  const p = sp(frame, Math.round((chunk[0].start - 0.05) * FPS), 18);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 52, display: "flex", justifyContent: "center", opacity: clamp01(p * 1.5), transform: `translateY(${(1 - p) * 16}px)` }}>
      <div style={{ background: dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.72)", backdropFilter: "blur(20px)", borderRadius: 40, padding: "12px 30px", fontSize: 34, fontWeight: 500, maxWidth: 1500, textAlign: "center" }}>
        {chunk.map((w, i) => <span key={i} style={{ color: t >= w.start ? A.white : "rgba(255,255,255,0.5)" }}>{w.text} </span>)}
      </div>
    </div>
  );
};

/* ---------- sound effects ---------- */
type Sfx = { f: number; name: string; vol: number };
const beatSfx = (b: Beat, s: SceneTiming, start: number): Sfx[] => {
  const out: Sfx[] = [];
  const add = (f: number, name: string, vol: number) => out.push({ f: Math.max(0, f), name, vol });
  if (b.img) add(start + 3, "pop", 0.32);
  switch (b.t) {
    case "list": b.items.forEach((it) => add(cueFrame(s, it.at) + 4, "pop", 0.36)); break;
    case "pile": b.items.forEach((it) => add(cueFrame(s, it.at) + 3, "coin", 0.26)); if (b.total) add(cueFrame(s, b.total.at), "alert", 0.3); break;
    case "vs": { const r = cueFrame(s, b.right.at ?? b.at); add(start + 2, "pop", 0.3); if (r > start + 6) add(r + 2, "pop", 0.32); break; }
    case "num":
      if (b.count === false) add(start + 2, "ding", 0.3);
      else { for (let k = 0; k < 24; k += 3) add(start + k, "tick", 0.16); add(start + 26, "ding", 0.3); }
      break;
    case "meter": b.stops.forEach((st, i) => add(cueFrame(s, st.at), i === b.stops.length - 1 && st.value >= 30 ? "alert" : "pop", 0.3)); break;
    case "bars": b.bars.forEach((x) => add(cueFrame(s, x.at), "pop", 0.3)); break;
    case "icon": add(start + 2, "pop", 0.38); break;
    case "warn": add(start + 3, "alert", 0.34); break;
    case "formula": for (let k = 0; k < b.text.length * 1.6; k += 4) add(start + 2 + k, "tick", 0.12); break;
    case "cta": add(start + 2, "chime", 0.34); break;
  }
  return out;
};
const sceneSfx = (spec: SceneSpec, s: SceneTiming, first: boolean): Sfx[] => {
  const starts = beatStarts(spec, s);
  const out: Sfx[] = first ? [] : [{ f: 0, name: "swoosh", vol: 0.3 }];
  spec.deco?.forEach((_, i) => { if (i < 3) out.push({ f: 6 + i * 5, name: "pop", vol: 0.12 }); });
  spec.beats.forEach((b, i) => {
    const st = Math.max(starts[i], 0);
    if (i > 0) out.push({ f: st, name: "whoosh", vol: 0.24 });
    out.push(...beatSfx(b, s, st));
  });
  return out;
};

/* ---------- whole lesson ---------- */
export const sceneLen = (s: SceneTiming) => Math.ceil((s.speech + 0.7) * FPS);
export const lessonLen = (scenes: SceneTiming[]) => scenes.reduce((n, s) => n + sceneLen(s), 0);

export const LessonVideo: React.FC<{ spec: LessonSpec; timing: { scenes: SceneTiming[] } }> = ({ spec, timing }) => {
  const frame = useCurrentFrame();
  const total = lessonLen(timing.scenes);
  return (
    <AbsoluteFill style={{ fontFamily: AFONT, background: A.black }}>
      <Audio src={staticFile("sfx/music.wav")} loop volume={(f) => 0.1 * clamp01(f / 30) * clamp01((total - f) / 45)} />
      <Series>
        {spec.scenes.map((sc, i) => {
          const s = timing.scenes.find((x) => x.id === sc.id);
          if (!s) throw new Error(`no timing for scene ${sc.id}`);
          const dark = sc.dark ?? i % 2 === 0;
          const len = sceneLen(s);
          return (
            <Series.Sequence key={sc.id} name={sc.id} durationInFrames={len}>
              <SceneView spec={sc} s={s} dark={dark} frames={len} />
              <Audio src={staticFile(s.audio)} />
              {sceneSfx(sc, s, i === 0).filter((x) => x.f < len).map((x, k) => (
                <Sequence key={k} from={x.f} durationInFrames={60} name={`sfx ${x.name}`} layout="none">
                  <Audio src={staticFile(`sfx/${x.name}.wav`)} volume={x.vol} />
                </Sequence>
              ))}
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
