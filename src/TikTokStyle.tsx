import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const words = [
  "REMOTION",
  "YA",
  "ESTÁ",
  "INSTALADO",
  "Y",
  "LISTO",
  "PARA",
  "CREAR",
  "VÍDEOS",
];

export const TikTokStyle: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const titleScale = spring({
    frame,
    fps,
    config: {damping: 12, stiffness: 180, mass: 0.7},
  });

  const wordIndex = Math.min(
    words.length - 1,
    Math.max(0, Math.floor((frame - 45) / 13)),
  );
  const wordFrame = Math.max(0, frame - 45 - wordIndex * 13);
  const wordScale = interpolate(wordFrame, [0, 4, 7], [0.8, 1.08, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const backgroundZoom = interpolate(frame, [0, 180], [1, 1.14]);

  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(circle at 50% 35%, #263b8f 0%, #101736 55%, #050816 100%)",
        color: "white",
        fontFamily:
          "Anton, Archivo Black, Montserrat, Arial Black, Arial, sans-serif",
        overflow: "hidden",
      }}
    >
      <AbsoluteFill
        style={{
          transform: `scale(${backgroundZoom})`,
          opacity: 0.28,
          background:
            "repeating-linear-gradient(135deg, transparent 0 46px, rgba(255,255,255,0.12) 46px 49px)",
        }}
      />

      <div
        style={{
          position: "absolute",
          top: 110,
          left: 40,
          right: 40,
          textAlign: "center",
          transform: `scale(${titleScale})`,
          lineHeight: 0.95,
          textShadow: "5px 5px 0 #000",
        }}
      >
        <div style={{fontSize: 64, color: "#22d3ee", letterSpacing: 1}}>
          VÍDEO CON
        </div>
        <div style={{fontSize: 92, color: "#fff7d6", letterSpacing: 1}}>
          REMOTION
        </div>
      </div>

      {frame >= 45 ? (
        <div
          style={{
            position: "absolute",
            top: 650,
            left: 30,
            right: 30,
            textAlign: "center",
            fontSize: words[wordIndex].length > 8 ? 76 : 96,
            fontWeight: 900,
            letterSpacing: 1,
            color:
              wordIndex === 3 || wordIndex === 8 ? "#ffe600" : "#ffffff",
            WebkitTextStroke: "3px black",
            textShadow: "6px 6px 0 #000",
            transform: `scale(${wordScale})`,
          }}
        >
          {words[wordIndex]}
        </div>
      ) : null}

      <div
        style={{
          position: "absolute",
          bottom: 150,
          left: 60,
          right: 60,
          textAlign: "center",
          fontFamily: "Arial, sans-serif",
          fontSize: 30,
          fontWeight: 700,
          color: "rgba(255,255,255,0.82)",
        }}
      >
        720 × 1280 · 30 fps · plantilla vertical lista
      </div>
    </AbsoluteFill>
  );
};
