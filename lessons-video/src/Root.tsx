import { Composition } from "remotion";
import { LessonVideo, lessonLen } from "./lib/apple";
import { FPS, SceneTiming } from "./lib/kit";
import { LESSONS } from "./lessons";
import t1 from "./lesson1/timing.json";
import t2 from "./lesson2/timing.json";
import t3 from "./lesson3/timing.json";
import t4 from "./lesson4/timing.json";
import t5 from "./lesson5/timing.json";
import t6 from "./lesson6/timing.json";
import t7 from "./lesson7/timing.json";
import t8 from "./lesson8/timing.json";

const TIMINGS = [t1, t2, t3, t4, t5, t6, t7, t8] as { scenes: SceneTiming[] }[];

export const RemotionRoot: React.FC = () => (
  <>
    {LESSONS.map((spec, i) => (
      <Composition
        key={spec.n}
        id={`Lesson${spec.n}`}
        component={LessonVideo}
        defaultProps={{ spec, timing: TIMINGS[i] }}
        durationInFrames={lessonLen(TIMINGS[i].scenes)}
        fps={FPS}
        width={1920}
        height={1080}
      />
    ))}
  </>
);
