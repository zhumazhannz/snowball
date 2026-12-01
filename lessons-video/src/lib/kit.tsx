import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from "remotion";

export const C = {
  ink: "#1e2a27",
  ink2: "#2a3833",
  cream: "#f2ede3",
  sand: "#e6dfcf",
  paper: "#faf7f1",
  mint: "#8fd1b0",
  green: "#2e6b4f",
  rust: "#a84b2f",
  orange: "#d9925f",
  muted: "#5d6b66",
};
export const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const FPS = 30;

export type Word = { text: string; start: number; end: number };
export type SceneTiming = { id: string; audio: string; speech: number; words: Word[] };

/** Scene length: the speech plus a short breath before the next scene. */
export const sceneFrames = (s: SceneTiming) => Math.ceil((s.speech + 0.9) * FPS);

/** Frame at which the n-th occurrence of `word` starts in this scene's voice-over. */
export const cue = (s: SceneTiming, word: string, nth = 0): number => {
  const hits = s.words.filter((w) => w.text.toLowerCase().replace(/[«»,.!?]/g, "") === word.toLowerCase());
  const w = hits[nth];
  if (!w) throw new Error(`cue: "${word}" #${nth} not found in scene ${s.id}`);
  return Math.round(w.start * FPS);
};

/** 0→1 spring that starts at `at` (frames). */
export const useIn = (at: number, damping = 14) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, config: { damping, mass: 0.7 } });
};

/** Element that rises and fades in at frame `at`. */
export const Rise: React.FC<{ at: number; dy?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ at, dy = 40, style, children }) => {
  const p = useIn(at);
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * dy}px)`, ...style }}>{children}</div>;
};

/** Number that counts up from `from` to `to` between frames `at` and `at + dur`. */
export const Counter: React.FC<{ at: number; dur?: number; from?: number; to: number; suffix?: string; style?: React.CSSProperties }> = ({ at, dur = 36, from = 0, to, suffix = " ₸", style }) => {
  const frame = useCurrentFrame();
  const v = interpolate(frame, [at, at + dur], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return <span style={{ fontVariantNumeric: "tabular-nums", ...style }}>{Math.round(v).toLocaleString("ru-RU")}{suffix}</span>;
};

export const Eyebrow: React.FC<{ color?: string; children: React.ReactNode }> = ({ color = C.green, children }) => (
  <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color }}>{children}</div>
);

/** Captions: shows the current phrase of the voice-over and highlights the spoken word. */
export const Captions: React.FC<{ s: SceneTiming; dark: boolean }> = ({ s, dark }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  // split into short phrases (max 7 words, break after punctuation in the source text order)
  const chunks: Word[][] = [];
  let cur: Word[] = [];
  s.words.forEach((w, i) => {
    cur.push(w);
    const next = s.words[i + 1];
    const pause = next ? next.start - w.end > 0.35 : true;
    if (cur.length >= 7 || pause) { chunks.push(cur); cur = []; }
  });
  if (cur.length) chunks.push(cur);
  const chunk = chunks.find((c) => t >= c[0].start - 0.05 && t <= c[c.length - 1].end + 0.4);
  if (!chunk) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 92, display: "flex", justifyContent: "center" }}>
      <div style={{ background: dark ? "rgba(242,237,227,0.1)" : "rgba(30,42,39,0.82)", color: C.cream, padding: "14px 28px", borderRadius: 6, fontSize: 38, maxWidth: 1500, textAlign: "center" }}>
        {chunk.map((w, i) => (
          <span key={i} style={{ color: t >= w.start ? C.mint : "rgba(242,237,227,0.65)" }}>{w.text} </span>
        ))}
      </div>
    </div>
  );
};
