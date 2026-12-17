import React from "react";
import {Composition} from "remotion";
import {TikTokStyle} from "./TikTokStyle";
import {PeleasFamosos} from "./PeleasFamosos";
import {ViralVideo} from "./ViralVideo";
import {VIDEOS} from "./videos/registry";

// Design canvas is 720x1280; compositions are registered at 1080x1920
// (design scaled x1.5) so rendering with --scale=1.3333333333333333 (4/3)
// outputs native 1440x2560 (2K vertical) without touching the design.
const Scaled: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div style={{position: "absolute", width: 720, height: 1280, transform: "scale(1.5)", transformOrigin: "0 0"}}>
    {children}
  </div>
);

const PeleasFamosos1080: React.FC = () => (
  <Scaled><PeleasFamosos /></Scaled>
);

const ViralVideo1080: React.FC<React.ComponentProps<typeof ViralVideo>> = (props) => (
  <Scaled><ViralVideo {...props} /></Scaled>
);

export const Root: React.FC = () => {
  return (
    <>
      <Composition id="TikTokStyle" component={TikTokStyle} durationInFrames={180} fps={30} width={720} height={1280} />
      <Composition id="PeleasFamosos" component={PeleasFamosos1080} durationInFrames={2256} fps={30} width={1080} height={1920} />
      {VIDEOS.map((v) => (
        <Composition
          key={v.id}
          id={v.id}
          component={ViralVideo1080}
          durationInFrames={Math.ceil(v.config.durationSec * 30)}
          fps={30}
          width={1080}
          height={1920}
          defaultProps={{config: v.config}}
        />
      ))}
    </>
  );
};
