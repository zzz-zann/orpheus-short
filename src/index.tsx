// Entry point for the Orpheus short
import { registerRoot, Composition } from "remotion";
import { OrpheusShort, ORPHEUS_FRAMES } from "./videos/orpheus/orpheus";

registerRoot(() => (
  <>
    <Composition
      id="OrpheusShort"
      component={OrpheusShort}
      durationInFrames={ORPHEUS_FRAMES}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{}}
    />
  </>
));