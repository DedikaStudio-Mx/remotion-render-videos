import React, {useEffect, useState} from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";

// Data-driven version of the validated PeleasFamosos style.
// Segment clips are pre-composed to 720x1280 with ffmpeg: the full clip
// centred (contain) over the same video blurred behind, so horizontal
// clips are never cropped to fill. Emoji slide/fade in smoothly, the
// first frame is clean (no flash/transition).

export type Caption = {text: string; startMs: number; endMs: number};
export type Block = {id: string; start: number; end: number; title: string; sub: string; color: string; emoji: string};
export type Segment = {start: number; end: number; clip: string; label?: string; color: string};
export type ViralConfig = {
  slug: string;
  audio: string;
  clipsDir: string;
  durationSec: number;
  captions: Caption[];
  keywords: Record<string, string>;
  blocks: Block[];
  segments: Segment[];
  sfx: {at: number; file: string; volume: number}[];
};

const FPS = 30;
const sec = (s: number) => Math.round(s * FPS);
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

const SegmentLabel: React.FC<{label: string; color: string}> = ({label, color}) => {
  const frame = useCurrentFrame();
  const pop = easeOut(frame / 9);
  return (
    <div style={{
      position: "absolute", left: 20, right: 20, top: 690, textAlign: "center",
      fontFamily: "Anton, 'Archivo Black', Arial Black, sans-serif",
      fontSize: label.length > 18 ? 52 : 68, color,
      WebkitTextStroke: "3px black", textShadow: "6px 6px 0 #000",
      opacity: pop,
      transform: `translateY(${(1 - pop) * 26}px) scale(${0.94 + pop * 0.06}) rotate(-2deg)`,
    }}>{label}</div>
  );
};

const Clip: React.FC<{src: string; duration: number; accent: string}> = ({src, duration, accent}) => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [0, Math.max(1, duration)], [1, 1.05], {extrapolateRight: "clamp"});
  return (
    <AbsoluteFill style={{backgroundColor: "#000", overflow: "hidden"}}>
      <OffthreadVideo
        src={src}
        muted
        style={{
          position: "absolute", inset: 0, width: "100%", height: "100%",
          objectFit: "cover", transform: `scale(${zoom})`,
          filter: "contrast(1.08) saturate(1.12)",
        }}
      />
      <AbsoluteFill style={{background: "linear-gradient(180deg, rgba(0,0,0,0.42) 0%, transparent 24%, transparent 62%, rgba(0,0,0,0.66) 100%)"}} />
      <div style={{position: "absolute", left: 0, right: 0, bottom: 0, height: 10, background: accent}} />
    </AbsoluteFill>
  );
};

const WordCaption: React.FC<{captions: Caption[]; keywords: Record<string, string>}> = ({captions, keywords}) => {
  const frame = useCurrentFrame();
  const ms = (frame / FPS) * 1000;
  const cap = captions.find((c) => ms >= c.startMs && ms < c.endMs)
    || [...captions].reverse().find((c) => ms >= c.startMs && ms - c.startMs < 450);
  if (!cap) return null;
  const clean = cap.text.replace(/[.,!?¿¡"]/g, "").toUpperCase();
  if (!clean) return null;
  const local = frame - sec(cap.startMs / 1000);
  const scale = interpolate(local, [0, 3, 6], [0.72, 1.14, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const rotate = interpolate(local, [0, 4], [-2.5, 0], {extrapolateRight: "clamp"});
  return (
    <div style={{
      position: "absolute", left: 24, right: 24, top: 880, textAlign: "center",
      fontFamily: "Anton, 'Archivo Black', Arial Black, sans-serif",
      fontSize: clean.length > 11 ? 78 : clean.length > 8 ? 92 : 112,
      lineHeight: 0.95, letterSpacing: 1,
      color: keywords[clean] || "#ffffff",
      WebkitTextStroke: "4px black",
      textShadow: "7px 7px 0 #000, -2px -2px 0 #000",
      transform: `scale(${scale}) rotate(${rotate}deg)`,
    }}>{clean}</div>
  );
};

const BlockOverlay: React.FC<{block: Block}> = ({block}) => {
  const frame = useCurrentFrame();
  const isHook = block.id === "hook";
  const titleIn = isHook ? 1 : easeOut(frame / 10);
  const emojiIn = easeOut((frame - 3) / 13);
  const bob = Math.sin(frame / 14) * 5;
  return (
    <>
      <div style={{
        position: "absolute", top: 54, left: 28, right: 28, textAlign: "center",
        opacity: titleIn,
        transform: `translateY(${(1 - titleIn) * -22}px)`,
        fontFamily: "Anton, 'Archivo Black', Arial Black, sans-serif",
      }}>
        <div style={{
          display: "inline-block", background: block.color, color: "#000",
          fontSize: block.title.length > 26 ? 42 : 52, lineHeight: 1,
          padding: "12px 20px 9px", transform: "rotate(-1.5deg)",
          boxShadow: "7px 7px 0 #000", letterSpacing: 0.5,
        }}>{block.title}</div>
        <div style={{
          marginTop: 14, color: "#fff", fontSize: 40, letterSpacing: 1,
          WebkitTextStroke: "2px black", textShadow: "5px 5px 0 #000",
        }}>{block.sub}</div>
      </div>
      <Img
        src={staticFile(`assets/emoji3d/${block.emoji}.png`)}
        style={{
          position: "absolute", left: 26, top: 300, width: 168, height: 168,
          opacity: emojiIn,
          transform: `translate(${-(1 - emojiIn) * 150}px, ${bob}px) scale(${0.92 + emojiIn * 0.08}) rotate(${-4 + emojiIn * 4}deg)`,
          filter: "drop-shadow(8px 10px 0 rgba(0,0,0,0.55))",
        }}
      />
    </>
  );
};

export const ViralVideo: React.FC<{config: ViralConfig}> = ({config}) => {
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    const fonts = [
      new FontFace("Anton", `url(${staticFile("assets/fonts/Anton.ttf")})`),
      new FontFace("Archivo Black", `url(${staticFile("assets/fonts/ArchivoBlack.ttf")})`),
    ];
    Promise.all(fonts.map((f) => f.load().then((loaded) => document.fonts.add(loaded))))
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);

  return (
    <AbsoluteFill style={{backgroundColor: "#000"}}>
      <Audio src={staticFile(config.audio)} />
      {config.sfx.map((s, i) => (
        <Sequence key={`sfx-${i}`} from={sec(s.at)} durationInFrames={sec(2)}>
          <Audio src={staticFile(`assets/sfx/${s.file}`)} volume={s.volume} />
        </Sequence>
      ))}
      {config.segments.map((segment, i) => (
        <Sequence key={`seg-${i}`} from={sec(segment.start)} durationInFrames={Math.max(1, sec(segment.end - segment.start))}>
          <Clip
            src={staticFile(`${config.clipsDir}/${segment.clip}.mp4`)}
            duration={sec(segment.end - segment.start)}
            accent={segment.color}
          />
          {segment.label ? <SegmentLabel label={segment.label} color={segment.color} /> : null}
        </Sequence>
      ))}
      {config.blocks.map((block) => (
        <Sequence key={block.id} from={sec(block.start)} durationInFrames={Math.max(1, sec(block.end - block.start))}>
          <BlockOverlay block={block} />
        </Sequence>
      ))}

      {[0.08, 0.48, 0.86].map((f, i) => (
        <Sequence key={`logo-${i}`} from={sec(config.durationSec * f)} durationInFrames={sec(2.64)}>
          <Img src={staticFile("assets/tukutun-logo.gif")} style={{position: "absolute", right: 22, top: 210, width: 200, filter: "drop-shadow(6px 8px 0 rgba(0,0,0,0.5))"}} />
        </Sequence>
      ))}
      <WordCaption captions={config.captions} keywords={config.keywords} />
    </AbsoluteFill>
  );
};
