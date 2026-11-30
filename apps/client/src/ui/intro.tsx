// The intro (DESIGN.md, The world is the menu): a studio card, white on black; then, out of the dark,
// the mark draws itself (the ring round from north, then the ridge and the Column inside it) and the
// name comes out of it either side, out of the blowing snow. The black lifts off the
// loading screen (gfx/survey.ts): the district being raised from the fire to the horizon, snow blowing
// across it, what's being built and how far along the bottom. When the world runs (main.ts draws its
// first frames behind this) the Column's fires glow, and the black comes back over the cut and lifts
// off the world, once the mark has finished drawing. Any key or click skips the studio card. What moves here is opacity and the
// transforms the compositor runs, so it keeps moving while the main thread builds the world.
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "./mark";
import { ui } from "./store";

/** ms the title shows at least: long enough for the mark to draw and the name to come out */
const TITLE_MIN = 2800;
/** sessionStorage: the studio card has been seen this session (another world's load opens on the title) */
export const SEEN = "zimovye:seen";

type Step = "studio" | "title" | "leaving";

export function Intro({
  stage,
  progress,
  error,
  done,
  onLeave,
  onGone,
}: {
  stage: string;
  progress: number;
  error: string | null;
  /** the world is built: the title may go */
  done: boolean;
  /** the cut onto the world begins (the menu and the camera's arrival start with it) */
  onLeave: () => void;
  onGone: () => void;
}) {
  const [step, setStep] = useState<Step>(() => (sessionStorage.getItem(SEEN) ? "title" : "studio"));
  const titleAt = useRef(performance.now());
  const go = (next: Step) => {
    if (next === "title") {
      titleAt.current = performance.now();
      sessionStorage.setItem(SEEN, "1");
      ui.actions.intro();
    }
    if (next === "leaving") onLeave();
    setStep(next);
  };
  // any key or click: past the studio card
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-binds with what a skip does
  useEffect(() => {
    const skip = () => {
      if (step === "studio") go("title");
    };
    addEventListener("keydown", skip);
    addEventListener("pointerdown", skip);
    return () => {
      removeEventListener("keydown", skip);
      removeEventListener("pointerdown", skip);
    };
  }, [step]);
  // the world is ready: the title goes once it has shown for long enough
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs as the step and the world change
  useEffect(() => {
    if (step !== "title" || !done || error) return;
    const t = setTimeout(() => go("leaving"), Math.max(0, TITLE_MIN - (performance.now() - titleAt.current)));
    return () => clearTimeout(t);
  }, [step, done, error]);
  const pct = Math.round(progress * 100);
  const ready = progress >= 1 && !error;
  return (
    <section
      aria-label="Zimovye"
      className={`intro fixed inset-0 grid place-items-center overflow-hidden ${step !== "studio" ? "has-title" : ""} ${ready ? "is-ready" : ""} ${step === "leaving" ? "is-leaving" : ""}`}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && step === "leaving") onGone();
      }}
    >
      {step === "studio" ? (
        <p
          className="intro-studio relative m-0 mr-[-0.62em] font-display text-[clamp(16px,2.1vw,30px)] text-white uppercase tracking-[0.62em]"
          onAnimationEnd={(e) => e.target === e.currentTarget && go("title")}
        >
          By Luan
        </p>
      ) : (
        <>
          <i className="intro-snow" aria-hidden="true" />
          <i className="intro-snow intro-snow-near" aria-hidden="true" />
          <div className="intro-title relative flex w-full flex-col items-center gap-[0.5em] px-6 text-[clamp(52px,9vw,128px)]">
            <Wordmark lit={ready} />
            <p
              className="intro-sub m-0 font-display font-normal text-[max(12px,0.13em)] text-frost-soft uppercase tracking-[0.42em]"
              lang="ru"
            >
              Зимовье · зима после вспышки
            </p>
            {error && (
              <p
                className="m-0 mt-6 flex max-w-[60ch] flex-wrap items-baseline justify-center gap-x-4 gap-y-1 text-center font-sans text-frost-soft text-sm"
                role="alert"
              >
                {error}
                <button
                  type="button"
                  className="cursor-pointer font-display font-semibold text-white uppercase tracking-[0.14em] underline underline-offset-4"
                  onClick={() => location.reload()}
                >
                  Reload page
                </button>
              </p>
            )}
          </div>
        </>
      )}
      {!error && (
        <>
          <p
            className="intro-stage absolute inset-x-6 bottom-5 m-0 flex items-baseline justify-between font-display text-[11px] text-frost-soft uppercase tracking-[0.24em]"
            aria-hidden="true"
          >
            <span>{ready ? "A zona está pronta" : stage}</span>
            <span className="tabular-nums">{pct}%</span>
          </p>
          <div
            className="intro-bar absolute inset-x-0 bottom-0 h-0.5 bg-white/10"
            role="progressbar"
            aria-label="Construindo o mundo"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-valuetext={`${ready ? "A zona está pronta" : stage} ${pct}%`}
          >
            <i style={{ transform: `translateX(${(progress - 1) * 100}%)` }} />
          </div>
        </>
      )}
    </section>
  );
}
