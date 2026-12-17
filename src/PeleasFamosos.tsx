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
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import captionsData from "./peleas-captions.json";

type Caption = {text: string; startMs: number; endMs: number};
const captions = captionsData as Caption[];

const FPS = 30;
const sec = (s: number) => Math.round(s * FPS);

// Block boundaries in seconds, aligned to Whisper word timings.
export const BLOCKS = [
  {id: "hook", start: 0, end: 4.72, title: "PELEAS DE FAMOSOS", sub: "QUE LLEGARON DEMASIADO LEJOS", color: "#ff2a2a", emoji: "scream", clips: ["will-7", "cardi-5", "kanye-4", "solange-4", "bloom-3"]},
  {id: "cardi", start: 4.72, end: 17.12, title: "1 · CARDI B vs NICKI MINAJ", sub: "EL ZAPATO VOLADOR", color: "#ff2a7a", emoji: "angry", clips: ["cardi-1", "cardi-2", "cardi-3", "cardi-4", "cardi-5", "cardi-6", "cardi-7", "cardi-8", "cardi-9"]},
  {id: "solange", start: 17.12, end: 31.04, title: "2 · SOLANGE vs JAY-Z", sub: "PELEA EN EL ASCENSOR", color: "#00e5ff", emoji: "eyes", clips: ["solange-1", "solange-2", "solange-3", "solange-4", "solange-5", "solange-6", "solange-7", "solange-8", "solange-9"]},
  {id: "bloom", start: 31.04, end: 43.8, title: "3 · ORLANDO BLOOM vs BIEBER", sub: "PUÑETAZO EN IBIZA", color: "#ffe600", emoji: "sunglasses", clips: ["bloom-1", "bloom-2", "bloom-3", "bloom-4", "bloom-5", "bloom-6", "bloom-7", "bloom-8"]},
  {id: "kanye", start: 43.8, end: 58.58, title: "4 · KANYE vs TAYLOR SWIFT", sub: "LE QUITÓ EL MICRÓFONO", color: "#b6ff00", emoji: "microphone", clips: ["kanye-1", "kanye-2", "kanye-3", "kanye-4", "kanye-5", "kanye-6", "kanye-7", "kanye-8", "kanye-9"]},
  {id: "will", start: 58.58, end: 71.84, title: "5 · WILL SMITH vs CHRIS ROCK", sub: "BOFETADA EN LOS OSCAR", color: "#ffb300", emoji: "exploding-head", clips: ["will-1", "will-2", "will-3", "will-4", "will-5", "will-6", "will-7", "will-8", "will-9", "will-10"]},
  {id: "close", start: 71.84, end: 75.2, title: "¿CUÁL FUE LA PEOR?", sub: "DILO EN COMENTARIOS", color: "#ff2a2a", emoji: "thinking", clips: ["will-9", "cardi-8", "kanye-8"]},
];


// Literal visual script: solo clip when a person is named, incident clip when
// the narration explains what happened / why, consequence clip after.
type Segment = {start: number; end: number; clip: string; label?: string; color: string};
export const SEGMENTS: Segment[] = [
  // Hook montage
  {start: 0, end: 0.95, clip: "will-7", color: "#ff2a2a"},
  {start: 0.95, end: 1.9, clip: "cardi-5", color: "#ff2a2a"},
  {start: 1.9, end: 2.85, clip: "kanye-4", color: "#ff2a2a"},
  {start: 2.85, end: 3.8, clip: "solange-4", color: "#ff2a2a"},
  {start: 3.8, end: 4.72, clip: "bloom-3", color: "#ff2a2a"},
  // 1 Cardi vs Nicki: solo, solo, VS, fiesta, discusión, zapato, golpe, Nicki, redes
  {start: 4.72, end: 5.28, clip: "cardi-3", color: "#ff2a7a"},
  {start: 5.28, end: 6.03, clip: "cardi-solo", label: "CARDI B", color: "#ff2a7a"},
  {start: 6.03, end: 6.88, clip: "nicki-solo", label: "VS NICKI MINAJ", color: "#ff2a7a"},
  {start: 6.88, end: 8.47, clip: "cardi-1", color: "#ff2a7a"},
  {start: 8.47, end: 9.85, clip: "cardi-4", color: "#ff2a7a"},
  {start: 9.85, end: 11.62, clip: "cardi-5", label: "¡EL ZAPATO!", color: "#ff2a7a"},
  {start: 11.62, end: 13.12, clip: "cardi-8", color: "#ff2a7a"},
  {start: 13.12, end: 15.26, clip: "nicki-solo", color: "#ff2a7a"},
  {start: 15.26, end: 17.12, clip: "cardi-9", color: "#ff2a7a"},
  // 2 Solange vs Jay-Z: solo, solo, Met Gala, seguridad, ascensor, Beyoncé, filtración, perdón
  {start: 17.12, end: 17.8, clip: "solange-2", color: "#00e5ff"},
  {start: 17.8, end: 18.79, clip: "solange-solo", label: "SOLANGE", color: "#00e5ff"},
  {start: 18.79, end: 19.53, clip: "jayz-solo", label: "VS JAY-Z", color: "#00e5ff"},
  {start: 19.53, end: 20.42, clip: "solange-1", color: "#00e5ff"},
  {start: 20.42, end: 21.72, clip: "solange-3", label: "CÁMARA DE SEGURIDAD", color: "#00e5ff"},
  {start: 21.72, end: 24.05, clip: "solange-4", color: "#00e5ff"},
  {start: 24.05, end: 26.24, clip: "beyonce-solo", label: "BEYONCÉ MIRANDO", color: "#00e5ff"},
  {start: 26.31, end: 28.5, clip: "solange-6", color: "#00e5ff"},
  {start: 28.5, end: 31.04, clip: "solange-9", color: "#00e5ff"},
  // 3 Orlando vs Justin: solo, solo, restaurante, puñetazo, separación, Instagram, escándalo
  {start: 31.04, end: 31.58, clip: "bloom-1", color: "#ffe600"},
  {start: 31.58, end: 32.35, clip: "orlando-solo", label: "ORLANDO BLOOM", color: "#ffe600"},
  {start: 32.35, end: 33.66, clip: "justin-solo", label: "VS JUSTIN BIEBER", color: "#ffe600"},
  {start: 33.66, end: 35.16, clip: "bloom-2", color: "#ffe600"},
  {start: 35.16, end: 38.03, clip: "bloom-3", label: "¡PUÑETAZO!", color: "#ffe600"},
  {start: 38.03, end: 38.9, clip: "bloom-5", color: "#ffe600"},
  {start: 38.9, end: 39.08, clip: "bloom-6", color: "#ffe600"},
  {start: 39.08, end: 40.92, clip: "justin-solo", label: "PROVOCANDO EN INSTAGRAM", color: "#ffe600"},
  {start: 40.92, end: 43.8, clip: "bloom-8", color: "#ffe600"},
  // 4 Kanye vs Taylor: solo, solo, premio, micrófono, Beyoncé, perdón, guerra
  {start: 43.8, end: 44.4, clip: "kanye-2", color: "#b6ff00"},
  {start: 44.4, end: 45.02, clip: "kanye-solo", label: "KANYE WEST", color: "#b6ff00"},
  {start: 45.02, end: 46.2, clip: "taylor-solo", label: "VS TAYLOR SWIFT", color: "#b6ff00"},
  {start: 46.2, end: 49.18, clip: "kanye-1", color: "#b6ff00"},
  {start: 49.18, end: 51.01, clip: "kanye-4", label: "LE QUITÓ EL MICRÓFONO", color: "#b6ff00"},
  {start: 51.01, end: 53.04, clip: "beyonce-solo", label: "BEYONCÉ", color: "#b6ff00"},
  {start: 53.04, end: 54.96, clip: "kanye-solo", color: "#b6ff00"},
  {start: 54.96, end: 58.58, clip: "kanye-8", color: "#b6ff00"},
  // 5 Will vs Chris: solo, solo, gala, broma Jada, bofetada, Oscar, veto 10 años
  {start: 58.58, end: 59.06, clip: "will-3", color: "#ffb300"},
  {start: 59.06, end: 59.61, clip: "will-solo", label: "WILL SMITH", color: "#ffb300"},
  {start: 59.61, end: 60.72, clip: "chris-solo", label: "VS CHRIS ROCK", color: "#ffb300"},
  {start: 60.72, end: 62.14, clip: "will-1", color: "#ffb300"},
  {start: 62.14, end: 63.84, clip: "will-5", label: "BROMA SOBRE JADA", color: "#ffb300"},
  {start: 63.84, end: 66.89, clip: "will-7", label: "¡BOFETADA EN DIRECTO!", color: "#ffb300"},
  {start: 66.89, end: 68.76, clip: "will-9", color: "#ffb300"},
  {start: 68.76, end: 71.84, clip: "will-10", label: "VETADO 10 AÑOS", color: "#ffb300"},
  // Close
  {start: 71.84, end: 72.9, clip: "will-9", color: "#ff2a2a"},
  {start: 72.9, end: 73.6, clip: "cardi-8", color: "#ff2a2a"},
  {start: 73.6, end: 75.2, clip: "kanye-8", color: "#ff2a2a"},
];

const SegmentLabel: React.FC<{label: string; color: string}> = ({label, color}) => {
  const frame = useCurrentFrame();
  const pop = 1 - Math.pow(1 - Math.min(1, Math.max(0, frame / 9)), 3);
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

const KEYWORDS: Record<string, string> = {
  PELEAS: "#ff2a2a", FAMOSOS: "#ffe600", LEJOS: "#ff2a2a", DIEZ: "#b6ff00",
  ZAPATO: "#ffe600", ASCENSOR: "#00e5ff", PUÑETAZO: "#ff2a2a",
  MICRÓFONO: "#b6ff00", BOFETADA: "#ff2a2a", OSCAR: "#ffb300",
  VETÓ: "#ff2a2a", IMPERDONABLE: "#ffe600", GUERRA: "#ff2a2a",
  ESCÁNDALO: "#ffe600", HUMILLANTE: "#ff2a7a", SILENCIO: "#00e5ff",
};

const Clip: React.FC<{name: string; duration: number; accent: string}> = ({name, duration, accent}) => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [0, duration], [1, 1.06], {extrapolateRight: "clamp"});
  const src = staticFile(`clips-peleas/${name}.mp4`);
  return (
    <AbsoluteFill style={{backgroundColor: "#000", overflow: "hidden"}}>
      {/* Same video behind, blurred, so horizontal clips are shown complete
          instead of being cropped to fill the vertical screen. */}
      <OffthreadVideo
        src={src}
        muted
        style={{
          position: "absolute", inset: 0, width: "100%", height: "100%",
          objectFit: "cover", transform: "scale(1.25)",
          filter: "blur(34px) brightness(0.55) saturate(1.25)",
        }}
      />
      <AbsoluteFill style={{alignItems: "center", justifyContent: "center"}}>
        <OffthreadVideo
          src={src}
          muted
          style={{
            width: "100%", height: "100%", objectFit: "contain",
            transform: `scale(${zoom})`,
            filter: "contrast(1.1) saturate(1.15) drop-shadow(0 18px 34px rgba(0,0,0,0.55))",
          }}
        />
      </AbsoluteFill>
      <AbsoluteFill style={{background: "linear-gradient(180deg, rgba(0,0,0,0.42) 0%, transparent 24%, transparent 62%, rgba(0,0,0,0.66) 100%)"}} />
      <div style={{position: "absolute", left: 0, right: 0, bottom: 0, height: 10, background: accent}} />
    </AbsoluteFill>
  );
};

const WordCaption: React.FC = () => {
  const frame = useCurrentFrame();
  const ms = (frame / FPS) * 1000;
  const cap = captions.find((c) => ms >= c.startMs && ms < c.endMs)
    || [...captions].reverse().find((c) => ms >= c.startMs && ms - c.startMs < 450);
  if (!cap) return null;
  const clean = cap.text.replace(/[.,!?¿¡]/g, "").toUpperCase();
  const local = frame - sec(cap.startMs / 1000);
  const scale = interpolate(local, [0, 3, 6], [0.72, 1.14, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const rotate = interpolate(local, [0, 4], [-2.5, 0], {extrapolateRight: "clamp"});
  return (
    <div style={{
      position: "absolute", left: 24, right: 24, top: 880, textAlign: "center",
      fontFamily: "Anton, 'Archivo Black', Arial Black, sans-serif",
      fontSize: clean.length > 11 ? 78 : clean.length > 8 ? 92 : 112,
      lineHeight: 0.95, letterSpacing: 1,
      color: KEYWORDS[clean] || "#ffffff",
      WebkitTextStroke: "4px black",
      textShadow: "7px 7px 0 #000, -2px -2px 0 #000",
      transform: `scale(${scale}) rotate(${rotate}deg)`,
    }}>{clean}</div>
  );
};

const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

const BlockOverlay: React.FC<{block: (typeof BLOCKS)[number]}> = ({block}) => {
  const frame = useCurrentFrame();
  const isHook = block.id === "hook";
  // Clean start: the hook title is simply there, no effect on frame 0.
  const titleIn = isHook ? 1 : easeOut(frame / 10);
  // Emoji: fast but smooth slide-in from the right with a fade, no pop.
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
          position: "absolute", right: 26, top: 300, width: 168, height: 168,
          opacity: emojiIn,
          transform: `translate(${(1 - emojiIn) * 150}px, ${bob}px) scale(${0.92 + emojiIn * 0.08}) rotate(${-4 + emojiIn * 4}deg)`,
          filter: "drop-shadow(8px 10px 0 rgba(0,0,0,0.55))",
        }}
      />
    </>
  );
};

export const PeleasFamosos: React.FC = () => {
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

  const sfx: {at: number; file: string; volume: number}[] = [
    {at: 0, file: "vine-boom.wav", volume: 0.5},
    {at: 4.72, file: "whoosh.wav", volume: 0.45},
    {at: 9.85, file: "whip.wav", volume: 0.5},
    {at: 17.12, file: "record-scratch.wav", volume: 0.4},
    {at: 31.04, file: "whoosh.wav", volume: 0.45},
    {at: 36.38, file: "bruh.wav", volume: 0.45},
    {at: 43.8, file: "ding.wav", volume: 0.45},
    {at: 49.94, file: "windows-xp-error.wav", volume: 0.35},
    {at: 58.58, file: "whoosh.wav", volume: 0.45},
    {at: 65.68, file: "vine-boom.wav", volume: 0.55},
    {at: 71.84, file: "whoosh.wav", volume: 0.4},
  ];

  return (
    <AbsoluteFill style={{backgroundColor: "#000"}}>
      <Audio src={staticFile("voice-peleas.mp3")} />
      {sfx.map((s, i) => (
        <Sequence key={i} from={sec(s.at)} durationInFrames={sec(2)}>
          <Audio src={staticFile(`assets/sfx/${s.file}`)} volume={s.volume} />
        </Sequence>
      ))}
      {SEGMENTS.map((segment, i) => (
        <Sequence key={i} from={sec(segment.start)} durationInFrames={sec(segment.end - segment.start)}>
          <Clip name={segment.clip} duration={sec(segment.end - segment.start)} accent={segment.color} />
          {segment.label ? <SegmentLabel label={segment.label} color={segment.color} /> : null}
        </Sequence>
      ))}
      {BLOCKS.map((block) => (
        <Sequence key={block.id} from={sec(block.start)} durationInFrames={sec(block.end - block.start)}>
          <BlockOverlay block={block} />
        </Sequence>
      ))}
      <WordCaption />
    </AbsoluteFill>
  );
};
