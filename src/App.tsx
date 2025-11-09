import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useAnimation } from "framer-motion";
import {
  ArrowLeft,
  HelpCircle,
  Volume2,
  User,
  BarChart3,
  ReceiptText,
  Wifi,
} from "lucide-react";

/* ========= CONFIG ========= */
const BASE_W = 360;
const BASE_H = 700;
const BG_URL = "/fruitsbg-image.jpg";

type FruitKey = "lemon" | "watermelon" | "apple";
const FRUITS: FruitKey[] = ["watermelon","lemon", "apple"];

// 6 slices, clockwise starting at 0deg (to the RIGHT)
const WHEEL_SLICES: FruitKey[] = [
  "apple",
  "lemon",
  "watermelon",
  "apple",
  "lemon",
  "watermelon",
];
const N = WHEEL_SLICES.length;
const SLICE_ANGLE = 360 / N;

// Pointer fixed at bottom
const POINTER_DEG = 270;
// tiny nudge for art alignment if needed
const CALIBRATION_DEG = 0;

const EMOJI: Record<FruitKey, string> = {
  watermelon: "🍉",
  lemon: "🍋",
  apple: "🍎",
};
const COLORS: Record<FruitKey, string> = {
  lemon: "#facc15",
  watermelon: "#22c55e",
  apple: "#ef4444",
};
const MULT: Record<FruitKey, number> = { lemon: 3, watermelon: 3, apple: 3 };

const CHIPS = [100, 500, 1000, 5000] as const;
const CHIP_COLORS: Record<
  (typeof CHIPS)[number],
  { base: string; border: string; inner: string }
> = {
  100: { base: "#35c97d", border: "#d5ffe9", inner: "#dfffee" },
  500: { base: "#3fa7ff", border: "#d6edff", inner: "#e8f5ff" },
  1000: { base: "#ff8a2b", border: "#ffe3c8", inner: "#fff2e7" },
  5000: { base: "#ff4fb8", border: "#ffd2ef", inner: "#ffe8f7" },
};

/* ========= WIN LOGIC ========= */
type WinMode =
  | "uniform"
  | "fixed"
  | "weightedByBets"
  | "inverseBets"
  | "pity"
  | "seeded";
type WinConfig = {
  mode: WinMode;
  fixed?: Partial<Record<FruitKey, number>>;
  pityBoost?: number;
  seed?: number;
};

const WIN_CONFIG: WinConfig = {
  mode: "fixed",
  fixed: { lemon: 0.5, watermelon: 0.3, apple: 0.4 },
};

/* ========= UTIL ========= */
const uid = (() => {
  let i = 0;
  return () => `id_${Date.now().toString(36)}_${i++}`;
})();

function useScale(ref: React.RefObject<HTMLDivElement | null>) {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const s = Math.min(r.width / BASE_W, r.height / BASE_H);
      setScale(Math.max(0.1, Math.min(1, s)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scale;
}
function centerOf(page: HTMLElement | null, el: HTMLElement | null) {
  if (!page || !el) return { x: 0, y: 0 };
  const pr = page.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  return {
    x: er.left - pr.left + er.width / 2,
    y: er.top - pr.top + er.height / 2,
  };
}
function fmt(n: number) {
  if (n >= 1_000_000) return Math.round(n / 1_000_000) + "M";
  if (n >= 1_000) return Math.round(n / 1_000) + "K";
  return n.toString();
}
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rngPickWeighted<T extends string>(
  weights: Record<T, number>,
  rng: () => number = Math.random
): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((s, [, w]) => s + Math.max(0, w), 0);
  if (total <= 0) return entries[~~(rng() * entries.length)][0];
  let r = rng() * total;
  for (const [k, w] of entries) {
    const v = Math.max(0, w);
    if ((r -= v) <= 0) return k;
  }
  return entries[entries.length - 1][0];
}
function normalizeProbs<T extends string>(
  p: Partial<Record<T, number>>,
  keys: T[]
): Record<T, number> {
  const base: Record<T, number> = Object.fromEntries(
    keys.map((k) => [k, 0])
  ) as any;
  for (const k of keys) base[k] = Math.max(0, p[k] ?? 0);
  const sum = keys.reduce((s, k) => s + base[k], 0);
  if (sum <= 0) keys.forEach((k) => (base[k] = 1));
  else keys.forEach((k) => (base[k] = base[k] / sum));
  return base;
}
function pickWinner(
  cfg: WinConfig,
  bets: Record<FruitKey, number>,
  fruits: FruitKey[],
  rng: () => number = Math.random
): FruitKey {
  const keys = fruits as FruitKey[];
  switch (cfg.mode) {
    case "uniform":
      return keys[~~(rng() * keys.length)];
    case "fixed": {
      const p = normalizeProbs(cfg.fixed ?? {}, keys);
      return rngPickWeighted(p, rng);
    }
    case "weightedByBets": {
      const max = Math.max(...keys.map((k) => bets[k]), 1);
      const weights = Object.fromEntries(
        keys.map((k) => [k, 1 + Math.round(5 * (bets[k] / max))])
      ) as Record<FruitKey, number>;
      return rngPickWeighted(weights, rng);
    }
    case "inverseBets": {
      const total = keys.reduce((s, k) => s + (bets[k] + 1), 0);
      const weights = Object.fromEntries(
        keys.map((k) => [k, total - (bets[k] + 1) + 1])
      ) as Record<FruitKey, number>;
      return rngPickWeighted(weights, rng);
    }
    case "pity": {
      const boost = Math.max(0, cfg.pityBoost ?? 0.5);
      const weights = Object.fromEntries(
        keys.map((k) => [k, 1 + (bets[k] > 0 ? boost : 0)])
      ) as Record<FruitKey, number>;
      return rngPickWeighted(weights, rng);
    }
    case "seeded": {
      const seededRng = mulberry32(cfg.seed ?? Date.now());
      return keys[~~(seededRng() * keys.length)];
    }
    default:
      return keys[~~(rng() * keys.length)];
  }
}

/* ========= ANGLE MATH ========= */
function computeSettleAngle(
  current: number,
  targetIndex: number,
  minSpins = 4
) {
  const center = targetIndex * SLICE_ANGLE + SLICE_ANGLE / 2 + CALIBRATION_DEG;
  const rawIdeal = POINTER_DEG - center;
  const settle =
    rawIdeal + 360 * Math.ceil((current + minSpins * 360 - rawIdeal) / 360);
  return settle;
}

const chipColorMap: Record<number, string> = {
  100: "#1fb141", // green (variant)
  500: "#16a34a", // green
  1000: "#3b82f6", // blue
  5000: "#fb923c", // orange
  10000: "#ef4444", // red
  50000: "#c084fc", // purple
};

/* ========= MAIN ========= */
export default function FruitLoopsGame() {
  const frameRef = useRef<HTMLDivElement>(null);
  const scale = useScale(frameRef);
  const pageRef = useRef<HTMLDivElement>(null);

  const [balance, setBalance] = useState(63000);
  const [selectedChip, setSelectedChip] = useState<(typeof CHIPS)[number]>(
    CHIPS[0]
  );
  const [bets, setBets] = useState<Record<FruitKey, number>>({
    lemon: 0,
    watermelon: 0,
    apple: 0,
  });
  const [history, setHistory] = useState<FruitKey[]>([]);
  

  const wheelControls = useAnimation();
  const [wheelRot, setWheelRot] = useState(0);

  const [state, setState] = useState<"betting" | "revealing">("betting");
  const [timeLeft, setTimeLeft] = useState(10);

  const [winner, setWinner] = useState<FruitKey | null>(null);
  const [winningIndex, setWinningIndex] = useState<number | null>(null); // <-- exact slice index chosen this round

  // active index from current rotation (fallback while not revealing)
  const activeIndex = (() => {
    const norm = (((POINTER_DEG - wheelRot) % 360) + 360) % 360;
    return Math.floor((norm + SLICE_ANGLE / 2) / SLICE_ANGLE) % N;
  })();

  const balanceRef = useRef<HTMLDivElement>(null);
  const betCardRef: Record<FruitKey, React.RefObject<HTMLDivElement | null>> = {
    lemon: useRef<HTMLDivElement>(null),
    watermelon: useRef<HTMLDivElement>(null),
    apple: useRef<HTMLDivElement>(null),
  };
  const chipRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const [toast, setToast] = useState<string | null>(null);
  const tip = (msg: string, ms = 1200) => {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  };

  /* ========= COIN FX ========= */
// replace your Fly type
type Fly = {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  delay?: number;
  value?: number; // chip denomination
};


  const [flies, setFlies] = useState<Fly[]>([]);
// replace addCoinBurst with this
function addCoinBurst (
  from: { x: number; y: number },
  to: { x: number; y: number },
  value?: number
) {
  const id = uid();
  // tiny jitter so it feels alive but still a single coin
  const jx = (Math.random() - 0.5) * 8;
  const jy = (Math.random() - 0.5) * 6;

  setFlies(f => [
    ...f,
    { id, from, to: { x: to.x + jx, y: to.y + jy }, value }
  ]);

/*   setTimeout(() => {
    setFlies(f => f.filter(x => x.id !== id));
  }, 1000); */
}


  const onPlace = (k: FruitKey) => {
    if (state !== "betting") return tip("Wait for next round");
    if (selectedChip > balance) return tip("Not enough coins");
// in onPlace, remove the dynamic count and call addSingleCoin
const from = chipRefs.current[selectedChip]
  ? centerOf(pageRef.current, chipRefs.current[selectedChip])
  : { x: BASE_W / 2, y: BASE_H - 60 };
const to = centerOf(pageRef.current, betCardRef[k].current);

// just one coin, carrying the selected chip value
addCoinBurst (from, to, selectedChip);


    setBets((s) => ({ ...s, [k]: s[k] + selectedChip }));
    setBalance((v) => v - selectedChip);
  };

  // initial orient slice 0 under pointer
  useEffect(() => {
    const settle0 = computeSettleAngle(0, 0, 0);
    setWheelRot(settle0);
    wheelControls.set({ rotate: settle0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // countdown
  useEffect(() => {
    if (state !== "betting") return;
    setWinningIndex(null); // clear highlight index at new round
    setTimeLeft(10);
    const t = setInterval(() => {
      setTimeLeft((s) => {
        if (s <= 1) {
          clearInterval(t);
          setState("revealing");
        }
        return Math.max(0, s - 1);
      });
    }, 1000);
    return () => clearInterval(t);
  }, [state]);

  // payout FX
  const [payoutFlies, setPayoutFlies] = useState<
    Array<{
      id: string;
      from: { x: number; y: number };
      to: { x: number; y: number };
    }>
  >([]);
  function payout(w: FruitKey) {
    const win = bets[w] * MULT[w];
    if (win <= 0) return;
    const from = centerOf(pageRef.current, betCardRef[w].current);
    const to = centerOf(pageRef.current, balanceRef.current);
    const ids = Array.from(
      { length: Math.min(10, Math.max(3, Math.floor(win / 1000))) },
      () => uid()
    );
    const pack = ids.map((id) => ({
      id,
      from: {
        x: from.x + (Math.random() - 0.5) * 20,
        y: from.y + (Math.random() - 0.5) * 10,
      },
      to: {
        x: to.x + (Math.random() - 0.5) * 8,
        y: to.y + (Math.random() - 0.5) * 8,
      },
    }));
    setPayoutFlies((p) => [...p, ...pack]);
    setTimeout(
      () => setPayoutFlies((p) => p.filter((x) => !ids.includes(x.id))),
      1100
    );
    setBalance((v) => v + win);
    tip(`You won +${fmt(win)}`);
  }

  /* ========= SPIN ========= */
  useEffect(() => {
    if (state !== "revealing") return;

    const nextWinner: FruitKey = pickWinner(WIN_CONFIG, bets, FRUITS);

    // choose EXACT slice index among duplicates
    const idxs = WHEEL_SLICES.map((f, i) => (f === nextWinner ? i : -1)).filter(
      (i) => i >= 0
    );
    const targetIndex = idxs[Math.floor(Math.random() * idxs.length)];
    setWinningIndex(targetIndex); // <-- store exact slice; use for gold lines

    const settle = computeSettleAngle(wheelRot, targetIndex, 4);

    (async () => {
      await wheelControls.start({
        rotate: settle - 8,
        rotateX: 6,
        rotateY: -4,
        transition: { duration: 0.25, ease: [0.22, 0.9, 0.18, 1] },
      });
      await wheelControls.start({
        rotate: settle,
        rotateX: 3,
        rotateY: -2,
        transition: { duration: 0.9, ease: [0.2, 0.8, 0.15, 1] },
      });

      setWheelRot(settle);
      setWinner(nextWinner);

      setTimeout(() => {
        payout(nextWinner);
        setHistory((h) => [nextWinner, ...h].slice(0, 12));
        setBets({ lemon: 0, watermelon: 0, apple: 0 });
        wheelControls.start({
          rotateX: 0,
          rotateY: 0,
          transition: { duration: 0.4 },
        });
        setFlies([]);
        setState("betting");
      }, 1000);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  /* ========= RENDER ========= */
  return (
    <div
      ref={frameRef}
      className="w-full h-full flex items-end justify-center overflow-hidden"
    >
      <style>{`
        @keyframes orbShine { 0%,100%{ transform: translateY(0); opacity:.55 } 50%{ transform: translateY(1px); opacity:.9 } }
        .frost { backdrop-filter: blur(10px) saturate(1.15); }
      `}</style>

      <div
        style={{
          width: BASE_W,
          height: BASE_H,
          transform: `scale(${scale})`,
          transformOrigin: "bottom center",
        }}
      >
        <div
          ref={pageRef}
          className="relative w-[360px] h-[700px] overflow-hidden"
        >
          {/* BG */}
          <div className="absolute inset-0">
            <img
              src={BG_URL}
              alt="bg"
              className="w-full h-full object-cover scale-[1.05]"
              style={{ filter: "blur(6px) saturate(1.08) brightness(1.05)" }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(255,255,255,.2) 0, rgba(255,255,255,0) 25%, rgba(0,0,0,0) 70%, rgba(0,0,0,.08) 100%)",
              }}
            />
          </div>

          {/* TITLE */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10">
  <div className="relative">
    {/* GOLD OUTER GLOW */}
    <div
      className="absolute inset-0 -z-10 blur-sm"
      style={{
        boxShadow: "0 0 28px rgba(255, 196, 86, .55)",
      }}
    />

    {/* MAIN PURPLE PILL */}
    <div
      className="relative px-8 py-2 rounded-full text-white font-extrabold tracking-wide select-none"
      style={{
        // deep-magenta to purple with hot-core
        background:
          "linear-gradient(180deg, #ff53e1 0%, #ff37c5 35%, #c424f1 70%, #8b1fd7 100%)",
        border: "3px solid #f6c249",
        boxShadow:
          "0 10px 24px rgba(0,0,0,.35), inset 0 2px 0 rgba(255,255,255,.35), inset 0 -10px 18px rgba(0,0,0,.25)",
        textShadow: "0 2px 0 rgba(98,0,140,.65)",
      }}
    >
      {/* inner bevel line */}
      <div
        className="pointer-events-none absolute inset-[2px] rounded-full"
        style={{
          border: "2px solid rgba(255,222,140,.7)",
          boxShadow:
            "inset 0 8px 18px rgba(255,255,255,.18), inset 0 -10px 18px rgba(0,0,0,.25)",
        }}
      />

      {/* glossy strip */}
      <div
        className="pointer-events-none absolute left-3 right-3 top-[4px] h-[36%] rounded-[999px]"
        style={{
          background:
            "linear-gradient(180deg, rgba(255,255,255,.85) 0%, rgba(255,255,255,.45) 45%, rgba(255,255,255,0) 100%)",
          mixBlendMode: "screen",
        }}
      />

      {/* TEXT */}
      <div className="relative z-10 mb-2 text-[17px] md:text-[16px] leading-none">
        FRUIT LOOPS
      </div>

      {/* GOLD END CAPS (left) */}
      <div className="absolute -left-8 top-1/2 -translate-y-1/2">
        <div
          className="relative w-10 h-10 -rotate-6"
          style={{ filter: "drop-shadow(0 3px 6px rgba(0,0,0,.35))" }}
        >
          {/* base leaf */}
          <div
            className="absolute inset-0 rounded-[14px]"
            style={{
              background:
                "linear-gradient(180deg,#ffd66a 0%, #ffbf36 55%, #f39b12 100%)",
              border: "2px solid #ffe49b",
            }}
          />
          {/* inner fold */}
          <div
            className="absolute left-1 right-3 top-1 bottom-1 rounded-[12px]"
            style={{
              background:
                "linear-gradient(180deg,#fff1bf 0%, #ffc861 60%, #e19011 100%)",
              boxShadow: "inset 0 8px 12px rgba(255,255,255,.35)",
            }}
          />
          {/* sparkle */}
          <div
            className="absolute left-2 right-4 top-1 h-2 rounded-full"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,255,255,.9), rgba(255,255,255,.4))",
            }}
          />
        </div>
      </div>

      {/* GOLD END CAPS (right — mirrored) */}
      <div className="absolute -right-8 top-1/2 -translate-y-1/2">
        <div
          className="relative w-10 h-10 rotate-6"
          style={{ filter: "drop-shadow(0 3px 6px rgba(0,0,0,.35))" }}
        >
          <div
            className="absolute inset-0 rounded-[14px]"
            style={{
              background:
                "linear-gradient(180deg,#ffd66a 0%, #ffbf36 55%, #f39b12 100%)",
              border: "2px solid #ffe49b",
            }}
          />
          <div
            className="absolute left-3 right-1 top-1 bottom-1 rounded-[12px]"
            style={{
              background:
                "linear-gradient(180deg,#fff1bf 0%, #ffc861 60%, #e19011 100%)",
              boxShadow: "inset 0 8px 12px rgba(255,255,255,.35)",
            }}
          />
          <div
            className="absolute left-4 right-2 top-1 h-2 rounded-full"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,255,255,.9), rgba(255,255,255,.4))",
            }}
          />
        </div>
      </div>

      {/* GOLD RIBBON FLOURISH (center bottom) */}
      <div
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 -bottom-[8px] w-[120px] h-[16px] rounded-[20px]"
        style={{
          background:
            "linear-gradient(180deg,#ffd66a 0%, #ffbf36 60%, #f39b12 100%)",
          border: "2px solid #ffe49b",
          boxShadow:
            "0 6px 10px rgba(0,0,0,.25), inset 0 6px 8px rgba(255,255,255,.35)",
        }}
      />
    </div>
  </div>
</div>


          {/* SIDE BUTTONS */}
          <div className="absolute left-3 top-20 grid gap-3 z-10">
            {[{ icon: ArrowLeft }, { icon: HelpCircle }, { icon: Volume2 }].map(
              ({ icon: Icon }, i) => (
                <button
                  key={i}
                  className="grid place-items-center w-9 h-9 rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
                  style={{
                    background: "linear-gradient(180deg,#c44fff,#8a25cc)",
                    border: "2px solid rgba(255,220,170,.9)",
                    boxShadow:
                      "0 0 10px rgba(191,58,243,.5), inset 0 1px 0 rgba(255,255,255,.4), 0 6px 14px rgba(0,0,0,.25)",
                  }}
                >
                  <Icon size={18} strokeWidth={2.2} />
                </button>
              )
            )}
          </div>
          <div className="absolute right-3 top-20 grid gap-3 z-10">
            {[{ icon: User }, { icon: BarChart3 }, { icon: ReceiptText }].map(
              ({ icon: Icon }, i) => (
                <button
                  key={i}
                  className="grid place-items-center w-9 h-9 rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
                  style={{
                    background: "linear-gradient(180deg,#c44fff,#8a25cc)",
                    border: "2px solid rgba(255,220,170,.9)",
                    boxShadow:
                      "0 0 10px rgba(191,58,243,.5), inset 0 1px 0 rgba(255,255,255,.4), 0 6px 14px rgba(0,0,0,.25)",
                  }}
                >
                  <Icon size={18} strokeWidth={2.2} />
                </button>
              )
            )}
          </div>

          {/* WHEEL */}
          <div className="absolute left-1/2 -translate-x-1/2 top-[130px]">
            <div className="relative w-56 h-56">
              {/* Rim */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle at 30% 25%, #ffe487 0 35%, #ffc64a 55%, #e98a13 75%, #b45a00 100%)",
                  boxShadow:
                    "0 14px 42px rgba(0,0,0,.35), inset 0 0 0 2px rgba(255,255,255,.35), inset 0 12px 20px rgba(255,255,255,.18)",
                }}
              >
                {Array.from({ length: 18 }).map((_, i) => (
                  <div
                    key={i}
                    className="absolute rounded-full"
                    style={{
                      width: 5,
                      height: 5,
                      left: "50%",
                      top: "50%",
                      transform: `translate(-50%,-50%) rotate(${
                        (360 / 18) * i
                      }deg) translateY(-106px)`,
                      background:
                        "radial-gradient(circle at 30% 30%, #fff 0 25%, #f3b83b 26% 60%, #a85f08 61% 100%)",
                    }}
                  />
                ))}
              </div>

              {/* Disc (rotating) */}
              <motion.div
                className="absolute inset-3 rounded-full overflow-hidden"
                animate={wheelControls}
                style={{
                  background:
                    "radial-gradient(140% 100% at 30% 20%, #8ac0ff 0 30%, #6ea6ff 55%, #4f86f7 100%)",
                  boxShadow:
                    "inset 0 3px 10px rgba(255,255,255,.6), inset 0 -8px 18px rgba(0,0,0,.35), inset 0 0 36px rgba(0,0,0,.22)",
                }}
              >
                {/* === SEPARATORS (highlight the slice under pointer) === */}
                {Array.from({ length: N }).map((_, i) => {
                  const idx = winningIndex ?? activeIndex;
                  const isGold = i === idx || i === (idx + 1) % N;

                  const bg =
                    isGold && state === "revealing"
                      ? "linear-gradient(180deg, #fff7cf 0%, #ffd868 35%, #ffb43b 65%, #a86c08 100%)"
                      : "linear-gradient(180deg, #ffffff, #f2f2f2 50%, #dcdcdc)";

                  const shadow = isGold
                    ? "0 0 6px rgba(255,215,124,.95), 0 0 12px rgba(255,215,124,.6), inset 0 0 1px rgba(255,255,255,.9)"
                    : "inset 0 0 1px rgba(255,255,255,.6)";

                  return (
                    <div
                      key={`sep-${i}`}
                      className="absolute -rotate-90"
                      style={{
                        left: "50%",
                        bottom: "50%",
                        transform: `translateX(-50%) rotate(${
                          i * SLICE_ANGLE
                        }deg)`,
                        transformOrigin: "bottom center",
                        width: 2,
                        height: "100%",
                        borderRadius: 999,
                        background: bg,
                        boxShadow: shadow,
                      }}
                    />
                  );
                })}

                {/* Fruit icons (centered per slice) */}
                {WHEEL_SLICES.map((k, i) => {
                  const centerA = i * SLICE_ANGLE + SLICE_ANGLE / 2;
                  return (
                    <div key={i} className="absolute inset-0">
                      <div
                        className="absolute text-3xl z-20"
                        style={{
                          left: "50%",
                          top: "50%",
                          transform: `translate(-50%,-50%) rotate(${centerA}deg) translate(70px) rotate(${-90}deg)`,
                        }}
                        aria-label={k}
                        title={k}
                      >
                        {EMOJI[k]}
                      </div>
                    </div>
                  );
                })}
              </motion.div>

              {/* CENTER TIMER + POINTER */}
              <div className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2">
                {/* golden glossy center button */}
                <div
                  className="w-16 h-16 rounded-full grid place-items-center text-amber-900 font-black text-3xl relative"
                  style={{
                    background:
                      "radial-gradient(circle at 35% 30%, #fff2c1 0 18%, #ffd45e 19% 52%, #ffb02e 53% 75%, #d8790a 100%)",
                    border: "3px solid #ffffff",
                    boxShadow:
                      "0 10px 24px rgba(0,0,0,.35), inset 0 2px 8px rgba(255,255,255,.6), inset 0 -8px 16px rgba(0,0,0,.25)",
                  }}
                >
                  {state === "betting" ? timeLeft : ""}
                  <div
                    className="absolute top-2 left-3 right-3 h-1/3 rounded-[999px] pointer-events-none"
                    style={{
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,.8), rgba(255,255,255,.35) 40%, rgba(255,255,255,0))",
                      mixBlendMode: "screen",
                    }}
                  />
                </div>

                {/* POINTER with white outline */}
                <div className="absolute left-1/2 -translate-x-1/2 -bottom-4">
                  {/* white outline */}
                  <div
                    style={{
                      width: 0,
                      height: 0,
                      borderLeft: "14px solid transparent",
                      borderRight: "14px solid transparent",
                      borderTop: "22px solid #ffffff",
                      filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))",
                      position: "relative",
                    }}
                  />
                  {/* orange fill */}
                  <div
                    style={{
                      position: "absolute",
                      left: "50%",
                      transform: "translateX(-50%) translateY(-20px)",
                      width: 0,
                      height: 0,
                      borderLeft: "12px solid transparent",
                      borderRight: "12px solid transparent",
                      borderTop: "18px solid #ffb02e",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
          {/* reound & ping */}
          <div className="absolute left-1/2 -translate-x-1/2 top-[350px] w-[332px] z-10 flex justify-between items-center">
            {/* Round Info */}
            <div className="text-white font-semibold text-sm tracking-wide">
              Round: <span className="text-amber-300">5</span>
            </div>

            {/* Connection Info */}
            <div className="flex items-center justify-center gap-1 p-1 bg-amber-300/50 rounded-lg shadow-lg text-green-500">
              <Wifi className="" size={16} />
              <span className="text-xs font-medium">460ms</span>
            </div>
          </div>

          {/* RESULT STRIP */}
      <div className="absolute left-1/2 -translate-x-1/2 top-[380px] w-[332px] z-10">
  <div
    className="rounded-lg px-3 py-1 frost"
    style={{
      background: "linear-gradient(180deg, rgba(210,245,160,.28), rgba(160,220,120,.18))",
      border: "1px solid rgba(255,255,255,.7)",
      boxShadow: "0 10px 24px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.6)",
    }}
  >
    <div className="flex items-center gap-2">
      <span className="text-white/90 text-sm drop-shadow">Result:</span>

      <div className="flex-1 overflow-hidden">
        <div className="flex items-center gap-1">
          {history.length ? (
            history.map((f, idx) => (
              <motion.div
                key={idx}
                initial={{ y: -6, opacity: 0, scale: 0.9 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 350, damping: 20, delay: idx * 0.02 }}
                className="relative "
                style={{
  
                }}
                title={f}
              >
                <span className="text-xl leading-none">{EMOJI[f]}</span>

                {/* NEW badge on latest (idx === 0) */}
                {idx === 0 && (
                  <span
                    className="absolute -top-0 -right-2 text-[5px] font-black px-1 py-[1px] rounded-full"
                    style={{
                      background: "linear-gradient(180deg,#22c55e,#16a34a)",
                      color: "#fff",
                      border: "1px solid rgba(255,255,255,.85)",
                      boxShadow: "0 2px 6px rgba(0,0,0,.2)",
                      letterSpacing: ".2px",
                    }}
                  >
                    NEW
                  </span>
                )}
              </motion.div>
            ))
          ) : (
            <span className="text-black/50 text-xs">—</span>
          )}
        </div>
      </div>
    </div>
  </div>
</div>


          {/* BET CARDS */}
          <BetsPanel
            FRUITS={FRUITS}
            COLORS={COLORS}
            EMOJI={EMOJI}
            MULT={MULT}
            bets={bets}
            fmt={fmt}
            onPlace={onPlace}
            betCardRef={betCardRef}
            selectedChip={selectedChip}
          />

          {/* BOTTOM BAR */}
          <BottomBar
            balance={balance}
            balanceRef={balanceRef}
            CHIPS={CHIPS}
            CHIP_COLORS={CHIP_COLORS}
            selectedChip={selectedChip}
            setSelectedChip={setSelectedChip}
            chipRefs={chipRefs}
            fmt={fmt}
          />

          {/* COIN FX */}
          <FxLayer flies={flies} payoutFlies={payoutFlies} />

          {/* TOAST */}
          <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-16">
            <AnimatePresence>
              {toast && (
                <motion.div
                  initial={{ y: -10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -10, opacity: 0 }}
                  className="px-3 py-1 rounded-full text-white text-[12px] font-semibold"
                  style={{
                    background: "linear-gradient(180deg,#1d4ed8,#2563eb)",
                    boxShadow: "0 10px 20px rgba(0,0,0,.25)",
                  }}
                >
                  {toast}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==== Small presentational sub-fns (inline for single-file; not separate components) ==== */
function BetsPanel({
  FRUITS,
  EMOJI,
  MULT,
  bets,
  fmt,
  onPlace,
  betCardRef,
  selectedChip,
}: any) {
  const PANEL_GRAD: Record<string, string> = {
    watermelon: "linear-gradient(180deg,#ffb545 0%, #ff9a27 55%, #ff7e1b 100%)",
    apple: "linear-gradient(180deg,#2dd45e 0%, #20ba51 55%, #159346 100%)",
    lemon: "linear-gradient(180deg,#ff655d 0%, #f04942 55%, #d62c24 100%)",
  };

  return (
    <div className="absolute left-1/2 -translate-x-1/2 top-[430px] w-[340px]">
      <div
        className="rounded-xl p-3 frost"
        style={{
          background:
            "linear-gradient(180deg, rgba(255,255,255,.35), rgba(255,255,255,.18))",
          border: "1px solid rgba(255,255,255,.65)",
          boxShadow:
            "0 12px 24px rgba(0,0,0,.22), inset 0 1px 0 rgba(255,255,255,.6)",
        }}
      >
        <div className="grid grid-cols-3 gap-3">
          {FRUITS.map((k: FruitKey) => {
            const panelGrad =
              PANEL_GRAD[k] ?? "linear-gradient(180deg,#22c55e,#159347)";
            return (
              <div key={k} className="relative mt-2">
                {/* Fruit badge */}
                <div
                  className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 w-7 h-7 rounded-full grid place-items-center"
                  style={{
                    background:
                      "radial-gradient(circle at 30% 25%, #ffffff 0 45%, #e6f4ff 46% 100%)",
                    border: "2px solid rgba(255,255,255,.9)",
                    boxShadow:
                      "0 6px 12px rgba(0,0,0,.25), inset 0 2px 0 rgba(255,255,255,.7)",
                  }}
                >
                  <span className="text-base" aria-hidden>
                    {EMOJI[k]}
                  </span>
                </div>

                {/* Card */}
                <div
                  ref={betCardRef[k]}
                  className="relative rounded-xl overflow-hidden pt-4 pb-1 text-center"
                  style={{
                    background: panelGrad,
                    border: "3px solid #f2b93e",
                    boxShadow:
                      "0 10px 18px rgba(0,0,0,.22), inset 0 0 0 1px rgba(255,255,255,.25)",
                    minHeight: 88, // shorter height
                  }}
                >
                  {/* Inner gold line (no pointer capture) */}
                  <div
                    className="pointer-events-none absolute inset-[4px] rounded-[10px]"
                    style={{
                      border: "2px solid rgba(255,215,128,.85)",
                      boxShadow:
                        "inset 0 5px 9px rgba(255,255,255,.12), inset 0 -8px 12px rgba(0,0,0,.24)",
                    }}
                  />

                  {/* Top total */}
                  <div
                    className="relative z-[1] pt-0.5 text-white font-extrabold"
                    style={{
                      fontSize: 14,
                      textShadow: "0 2px 0 rgba(0,0,0,.18)",
                    }}
                  >
                    {fmt(bets[k])}
                  </div>

                  {/* Watermark */}
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    style={{
                      fontSize: 68,
                      opacity: 0.1,
                      filter: "blur(0.6px)",
                      transform: "translateY(4px)",
                    }}
                  >
                    {EMOJI[k]}
                  </div>

                  {/* X multiplier */}
                  <div className="relative z-[1] py-0.5">
                    <div
                      className="font-black"
                      style={{
                        fontSize: 30, // slightly smaller
                        color: "rgba(0,0,0,.65)",
                        textShadow:
                          "0 2px 0 rgba(255,255,255,.2), 0 3px 8px rgba(0,0,0,.25)",
                        letterSpacing: 0.5,
                      }}
                    >
                      X{MULT[k]}
                    </div>
                  </div>

                  {/* Bottom "You: n" */}
                  <div className="relative z-[1] pb-1">
                    <span
                      className="text-[11px] font-bold"
                      style={{
                        color: "#d7ff5f",
                        textShadow: "0 1px 0 rgba(0,0,0,.25)",
                      }}
                    >
                      You: {fmt(bets[k])}
                    </span>
                  </div>

                  {/* CLICK OVERLAY — on top to capture clicks */}
                  <button
                    onClick={() => onPlace(k)}
                    className="absolute inset-0 rounded-xl z-20 pointer-events-auto"
                    title={`Bet ${selectedChip} on ${k}`}
                    aria-label={`Bet ${selectedChip} on ${k}`}
                    style={{ outline: "none", background: "transparent" }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BottomBar({
  balance,
  balanceRef,
  CHIPS,
  selectedChip,
  setSelectedChip,
  chipRefs,
  fmt,
}: any) {
  return (
    <div
      className="absolute left-1/2 -translate-x-1/2 bottom-2 w-[350px] rounded-xl px-3 py-3 frost"
      style={{
        background:
          "linear-gradient(180deg, rgba(255,255,255,.35), rgba(255,255,255,.18))",
        border: "1px solid rgba(255,255,255,.65)",
        boxShadow:
          "0 14px 28px rgba(0,0,0,.22), inset 0 1px 0 rgba(255,255,255,.6)",
      }}
    >
      <div className="flex items-center gap-3">
        <div
          ref={balanceRef}
          className="flex  items-center gap-2 px-2 py-1 rounded-lg text-sm frost"
          style={{
            background: "rgba(255,255,255,.7)",
            border: "1px solid #fff",
            boxShadow: "0 6px 16px rgba(0,0,0,.15)",
          }}
        >
          <div className="w-6 h-6 rounded-full grid place-items-center bg-white border">
            👤
          </div>
          <div className="text-xs">
            <div className="font-semibold text-purple-800">Samuel</div>
            <div className="text-pink-700 font-black">💰{fmt(balance)}</div>
          </div>
        </div>

        <div className="flex-1 flex justify-end gap-2">
          {CHIPS?.map((v: number) => {
            const color = chipColorMap[v] || "#6b7280";
            const selected = selectedChip === v;
            const afford = balance >= v;

            return (
              <motion.button
                key={v}
                ref={(el) => {
                  chipRefs.current[v] = el as HTMLButtonElement | null;
                  return undefined;
                }}
                whileTap={{ scale: 0.95, rotate: -2 }}
                onClick={() => {
                  if (!afford) {
                    //   tip?.("Not enough balance for this chip");
                    return;
                  }
                  setSelectedChip(v);
                }}
                className="relative rounded-full grid place-items-center transition-all duration-200 focus:outline-none"
                style={{
                  width: 48,
                  height: 48,
                  transformStyle: "preserve-3d",
                  boxShadow: selected
                    ? `0 0 0 3px rgba(255,255,255,.18), 0 10px 20px ${color}55`
                    : "0 8px 16px rgba(0,0,0,.35)",
                  border: `2px solid ${
                    selected ? color : "rgba(255,255,255,.14)"
                  }`,
                  background: `
            conic-gradient(
              #fff 0 15deg, ${color} 15deg 45deg,
              #fff 45deg 60deg, ${color} 60deg 90deg,
              #fff 90deg 105deg, ${color} 105deg 135deg,
              #fff 135deg 150deg, ${color} 150deg 180deg,
              #fff 180deg 195deg, ${color} 195deg 225deg,
              #fff 225deg 240deg, ${color} 240deg 270deg,
              #fff 270deg 285deg, ${color} 285deg 315deg,
              #fff 315deg 330deg, ${color} 330deg 360deg
            )
          `,
                  cursor: afford ? "pointer" : "not-allowed",
                  opacity: afford ? 1 : 0.6,
                }}
                title={`${v}`}
                aria-label={`Select chip ${v}`}
                aria-disabled={!afford}
              >
                {/* Inner disk */}
                <div
                  className="absolute rounded-full grid place-items-center text-[10px] font-extrabold tabular-nums"
                  style={{
                    width: 34,
                    height: 34,
                    background: selected
                      ? "radial-gradient(circle at 50% 40%, #ffffff, #f0f9ff 65%, #dbeafe)"
                      : "radial-gradient(circle at 50% 40%, #ffffff, #f3f4f6 65%, #e5e7eb)",
                    border: "2px solid rgba(0,0,0,.15)",
                    color: selected ? "#0b3a8e" : "#1f2937",
                    boxShadow: "inset 0 2px 0 rgba(255,255,255,.45)",
                  }}
                >
                  {v >= 1000 ? v / 1000 + "K" : v}
                </div>

                {/* Selection glow */}
                {selected && (
                  <div
                    className="absolute inset-[-4px] rounded-full pointer-events-none"
                    style={{
                      border: `2px solid ${color}88`,
                      boxShadow: `0 0 0 4px ${color}33, 0 0 20px ${color}66`,
                    }}
                  />
                )}
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function FxLayer({ flies, payoutFlies }: any) {
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-50">
        <AnimatePresence>
          {flies.map((f: any) => (
            <motion.div
              key={f.id}
              initial={{ x: f.from.x, y: f.from.y, opacity: 0, scale: 0.9 }}
              animate={{ x: f.to.x, y: f.to.y, opacity: 1, scale: 1, rotate: 360 }}
              exit={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 240, damping: 20 }}
              className="absolute"
            >
              <Coin value={f.value} />   {/* <-- chip-matched */}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="pointer-events-none absolute inset-0 z-50">
        <AnimatePresence>
          {payoutFlies.map((f: any) => (
            <motion.div
              key={f.id}
              initial={{ x: f.from.x, y: f.from.y, opacity: 0, scale: 0.9 }}
              animate={{ x: f.to.x, y: f.to.y, opacity: 1, scale: 1, rotate: 360 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ type: "spring", stiffness: 240, damping: 20 }}
              className="absolute"
            >
              <Coin />                    {/* <-- keep gold payout */}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}


/* ========= Tiny Coin ========= */

type CoinProps = { value: number };

function Coin({ value }: CoinProps) {
  // use your chipColorMap
  const color = value ? (chipColorMap[value] || null) : null;

  // If a chip value is provided, draw a mini chip (e.g., 100 = green)
  if (color) {
    return (
      <div
        className="relative grid place-items-center"
        style={{
          width: 20, height: 20, borderRadius: 999,
          background: `
            conic-gradient(
              #fff 0 15deg, ${color} 15deg 45deg,
              #fff 45deg 60deg, ${color} 60deg 90deg,
              #fff 90deg 105deg, ${color} 105deg 135deg,
              #fff 135deg 150deg, ${color} 150deg 180deg,
              #fff 180deg 195deg, ${color} 195deg 225deg,
              #fff 225deg 240deg, ${color} 240deg 270deg,
              #fff 270deg 285deg, ${color} 285deg 315deg,
              #fff 315deg 330deg, ${color} 330deg 360deg
            )
          `,
          border: `2px solid ${color}`,
          boxShadow: "0 8px 16px rgba(0,0,0,.35)",
        }}
      >
        <div
          className="grid place-items-center"
          style={{
            width: 14, height: 14, borderRadius: 999,
            background: "radial-gradient(circle at 50% 40%, #ffffff, #f3f4f6 65%, #e5e7eb)",
            border: "1px solid rgba(0,0,0,.15)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,.45)",
            fontSize: 7, fontWeight: 900, color: "#1f2937", lineHeight: 1,
          }}
        >
          {value >= 1000 ? `${value / 1000}K` : value}
        </div>
      </div>
    );
  }

  // No value passed (payouts) => gold coin
  return (
    <div
      className="w-5 h-5 rounded-full border shadow-md flex items-center justify-center"
      style={{
        background: "radial-gradient(circle at 40% 30%, #fde68a, #fbbf24 55%, #f59e0b)",
        borderColor: "#fbbf24",
        boxShadow: "0 14px 40px rgba(0,0,0,.5), inset 0 2px 0 rgba(255,255,255,.45)",
      }}
    >
      <div
        className="w-5 h-5 rounded-full flex items-center justify-center"
        style={{
          background: "radial-gradient(circle at 40% 30%, #fff3c4, #fcd34d 60%, #fbbf24)",
          border: "1px solid #facc15",
        }}
      >
        <span className="text-amber-900 text-[5px] font-extrabold">$</span>
      </div>
    </div>
  );
}


// import React, { useEffect, useRef, useState } from "react";
// import { motion, AnimatePresence, useAnimation } from "framer-motion";
// import { ArrowLeft, HelpCircle, Volume2, User, BarChart3, ReceiptText, Wifi, icons } from "lucide-react";
// import type { RoundWinnerEntry } from "./RoundWinnersModal";
// import RoundWinnersModal from "./RoundWinnersModal";
// import type { RankItem } from "./LeaderboardModal";
// import LeaderboardModal from "./LeaderboardModal";
// import type { RecordEntry } from "./Record";
// import Record from "./Record";
// import History from "./History";
// import GameRules from "./GameRules";

// /* ========= CONFIG ========= */
// const BASE_W = 360;
// const BASE_H = 700;
// const BG_URL = "/fruitsbg-image.jpg";

// type FruitKey = "lemon" | "watermelon" | "apple";
// const FRUITS: FruitKey[] = ["lemon", "watermelon", "apple"];

// // 6 slices, clockwise starting at 0deg (to the RIGHT)
// const WHEEL_SLICES: FruitKey[] = ["apple", "lemon", "watermelon", "apple", "lemon", "watermelon"];
// const N = WHEEL_SLICES.length;
// const SLICE_ANGLE = 360 / N;

// // Pointer fixed at bottom
// const POINTER_DEG = 270;
// // tiny nudge for art alignment if needed
// const CALIBRATION_DEG = 0;

// const EMOJI: Record<FruitKey, string> = { lemon: "🍋", watermelon: "🍉", apple: "🍎" };
// const COLORS: Record<FruitKey, string> = { lemon: "#facc15", watermelon: "#22c55e", apple: "#ef4444" };
// const MULT: Record<FruitKey, number> = { lemon: 3, watermelon: 3, apple: 3 };

// const CHIPS = [100, 500, 1000, 5000] as const;
// const CHIP_COLORS: Record<(typeof CHIPS)[number], { base: string; border: string; inner: string }> = {
//   100: { base: "#35c97d", border: "#d5ffe9", inner: "#dfffee" },
//   500: { base: "#3fa7ff", border: "#d6edff", inner: "#e8f5ff" },
//   1000: { base: "#ff8a2b", border: "#ffe3c8", inner: "#fff2e7" },
//   5000: { base: "#ff4fb8", border: "#ffd2ef", inner: "#ffe8f7" },
// };

// /* ========= WIN LOGIC ========= */
// type WinMode = "uniform" | "fixed" | "weightedByBets" | "inverseBets" | "pity" | "seeded";
// type WinConfig = { mode: WinMode; fixed?: Partial<Record<FruitKey, number>>; pityBoost?: number; seed?: number };

// const WIN_CONFIG: WinConfig = {
//   mode: "fixed",
//   fixed: { lemon: 0.5, watermelon: 0.3, apple: 0.4 },
// };

// const MAX_HISTORY = 40; // Maximum number of history records to keep

// const initialRecords: RecordEntry[] = [
//   { time: "1:15 PM", bet: 2000, result: "🍎", win: -2000 },
//   { time: "2:00 PM", bet: 500, result: "🍋", win: +750 },
//   { time: "3:45 PM", bet: 1500, result: "🍉", win: -1500 },
// ];

// /* ========= UTIL ========= */
// const uid = (() => { let i = 0; return () => `id_${Date.now().toString(36)}_${i++}`; })();

// function useScale(ref: React.RefObject<HTMLDivElement>) {
//   const [scale, setScale] = useState(1);
//   useEffect(() => {
//     const el = ref.current; if (!el) return;
//     const ro = new ResizeObserver(() => {
//       const r = el.getBoundingClientRect();
//       const s = Math.min(r.width / BASE_W, r.height / BASE_H);
//       setScale(Math.max(0.1, Math.min(1, s)));
//     });
//     ro.observe(el);
//     return () => ro.disconnect();
//   }, [ref]);
//   return scale;
// }
// function centerOf(page: HTMLElement | null, el: HTMLElement | null) {
//   if (!page || !el) return { x: 0, y: 0 };
//   const pr = page.getBoundingClientRect();
//   const er = el.getBoundingClientRect();
//   return { x: er.left - pr.left + er.width / 2, y: er.top - pr.top + er.height / 2 };
// }
// function fmt(n: number) { if (n >= 1_000_000) return Math.round(n / 1_000_000) + "M"; if (n >= 1_000) return Math.round(n / 1_000) + "K"; return n.toString(); }
// function mulberry32(seed: number) { return () => { let t = (seed += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// function rngPickWeighted<T extends string>(weights: Record<T, number>, rng: () => number = Math.random): T {
//   const entries = Object.entries(weights) as [T, number][]; const total = entries.reduce((s, [, w]) => s + Math.max(0, w), 0);
//   if (total <= 0) return entries[~~(rng() * entries.length)][0];
//   let r = rng() * total; for (const [k, w] of entries) { const v = Math.max(0, w); if ((r -= v) <= 0) return k; }
//   return entries[entries.length - 1][0];
// }
// function normalizeProbs<T extends string>(p: Partial<Record<T, number>>, keys: T[]): Record<T, number> {
//   const base: Record<T, number> = Object.fromEntries(keys.map(k => [k, 0])) as any;
//   for (const k of keys) base[k] = Math.max(0, p[k] ?? 0);
//   const sum = keys.reduce((s, k) => s + base[k], 0);
//   if (sum <= 0) keys.forEach(k => (base[k] = 1)); else keys.forEach(k => (base[k] = base[k] / sum));
//   return base;
// }
// function pickWinner(cfg: WinConfig, bets: Record<FruitKey, number>, fruits: FruitKey[], rng: () => number = Math.random): FruitKey {
//   const keys = fruits as FruitKey[];
//   switch (cfg.mode) {
//     case "uniform": return keys[~~(rng() * keys.length)];
//     case "fixed": { const p = normalizeProbs(cfg.fixed ?? {}, keys); return rngPickWeighted(p, rng); }
//     case "weightedByBets": { const max = Math.max(...keys.map(k => bets[k]), 1); const weights = Object.fromEntries(keys.map(k => [k, 1 + Math.round(5 * (bets[k] / max))])) as Record<FruitKey, number>; return rngPickWeighted(weights, rng); }
//     case "inverseBets": { const total = keys.reduce((s, k) => s + (bets[k] + 1), 0); const weights = Object.fromEntries(keys.map(k => [k, total - (bets[k] + 1) + 1])) as Record<FruitKey, number>; return rngPickWeighted(weights, rng); }
//     case "pity": { const boost = Math.max(0, cfg.pityBoost ?? 0.5); const weights = Object.fromEntries(keys.map(k => [k, 1 + (bets[k] > 0 ? boost : 0)])) as Record<FruitKey, number>; return rngPickWeighted(weights, rng); }
//     case "seeded": { const seededRng = mulberry32(cfg.seed ?? Date.now()); return keys[~~(seededRng() * keys.length)]; }
//     default: return keys[~~(rng() * keys.length)];
//   }
// }

// /* ========= ANGLE MATH ========= */
// function computeSettleAngle(current: number, targetIndex: number, minSpins = 4) {
//   const center = targetIndex * SLICE_ANGLE + SLICE_ANGLE / 2 + CALIBRATION_DEG;
//   const rawIdeal = POINTER_DEG - center;
//   const settle = rawIdeal + 360 * Math.ceil((current + minSpins * 360 - rawIdeal) / 360);
//   return settle;
// }

// /* ========= MAIN ========= */
// export default function FruitLoopsGame() {
//   const frameRef = useRef<HTMLDivElement>(null);
//   const scale = useScale(frameRef);
//   const pageRef = useRef<HTMLDivElement>(null);

//   const [balance, setBalance] = useState(63000);
//   const [selectedChip, setSelectedChip] = useState<(typeof CHIPS)[number]>(CHIPS[0]);
//   const [bets, setBets] = useState<Record<FruitKey, number>>({ lemon: 0, watermelon: 0, apple: 0 });
//   const [history, setHistory] = useState<RecordEntry[]>([]);
//   const [showHistoryModal, setShowHistoryModal] = useState(false); // Control the modal visibility
//   const [showGameRules, setShowGameRules] = useState(false);
//   const [winsByPlayer, setWinsByPlayer] = useState<Record<string, number>>({});
//   const [roundCounter, setRoundCounter] = useState(1); // Round counter
//   const [intermissionSec, setIntermissionSec] = useState<number | null>(null); // Intermission timer state
//   const [state, setState] = useState<"betting" | "revealing">("betting");
//   const [timeLeft, setTimeLeft] = useState(10);
//   const [showWinnerDialog, setShowWinnerDialog] = useState(false); // Round winner dialog state
//   const [showLeaderboard, setShowLeaderboard] = useState(false); // Show leaderboard modal
//   const [showRecord, setShowRecord] = useState(false);
//   const [showRankingDialog, setShowRankingDialog] = useState(false); // Ranking dialog state
//   const [showRoundWinners, setShowRoundWinners] = useState(false); // State for showing the Round Winners Modal
//   const [roundDetails, setRoundDetails] = useState({ winner: "", bet: 0, winAmount: 0 }); // For winner dialog
//   const [roundWinners, setRoundWinners] = useState<RoundWinnerEntry[]>([]);
//   const [records, setRecords] = useState<RecordEntry[]>(initialRecords);  // Store game records
//   const [ranking, setRanking] = useState<RankItem[]>([]);
//   const [winner, setWinner] = useState<FruitKey | null>(null);
//   const [winningIndex, setWinningIndex] = useState<number | null>(null);
//   const [toast, setToast] = useState<string | null>(null);
//   const tip = (msg: string, ms = 1200) => { setToast(msg); setTimeout(() => setToast(null), ms); };

//   const wheelControls = useAnimation();
//   const [wheelRot, setWheelRot] = useState(0);

//   const [payoutFlies, setPayoutFlies] = useState<Array<{ id: string, from: { x: number, y: number }, to: { x: number, y: number } }>>([]);
//   // <-- exact slice index chosen this round

//   // active index from current rotation (fallback while not revealing)
//   const activeIndex = (() => {
//     const norm = ((POINTER_DEG - wheelRot) % 360 + 360) % 360;
//     return Math.floor((norm + SLICE_ANGLE / 2) / SLICE_ANGLE) % N;
//   })();

//   const balanceRef = useRef<HTMLDivElement>(null);
//   const betCardRef: Record<FruitKey, React.RefObject<HTMLDivElement>> = {
//     lemon: useRef<HTMLDivElement>(null),
//     watermelon: useRef<HTMLDivElement>(null),
//     apple: useRef<HTMLDivElement>(null),
//   };
//   const chipRefs = useRef<Record<number, HTMLButtonElement | null>>({});

//   /* ========= COIN FX ========= */
//   type Fly = { id: string; from: { x: number; y: number }; to: { x: number; y: number }; delay?: number; };
//   const [flies, setFlies] = useState<Fly[]>([]);
//   function addCoinBurst(from: { x: number; y: number }, to: { x: number; y: number }, count = 3) {
//     const pack: Fly[] = Array.from({ length: count }, (_, i) => {
//       const jx = (Math.random() - 0.5) * 22; const jy = (Math.random() - 0.5) * 14;
//       const delay = i * 0.03 + Math.random() * 0.04;
//       return { id: uid(), from, to: { x: to.x + jx, y: to.y + jy }, delay };
//     });
//     setFlies(f => [...f, ...pack].slice(-200));
//   }

//   const onPlace = (k: FruitKey) => {
//     if (state !== "betting") return tip("Wait for next round");
//     if (selectedChip > balance) return tip("Not enough coins");
//     const from = chipRefs.current[selectedChip] ? centerOf(pageRef.current, chipRefs.current[selectedChip]) : { x: BASE_W / 2, y: BASE_H - 60 };
//     const to = centerOf(pageRef.current, betCardRef[k].current);
//     const count = Math.max(1, Math.min(10, Math.round(selectedChip / 200)));
//     addCoinBurst(from, to, count);
//     setBets(s => ({ ...s, [k]: s[k] + selectedChip }));
//     setBalance(v => v - selectedChip);
//   };

//   // initial orient slice 0 under pointer
//   useEffect(() => {
//     const settle0 = computeSettleAngle(0, 0, 0);
//     setWheelRot(settle0);
//     wheelControls.set({ rotate: settle0 });
//   }, []);

//   // --- Round Counter Logic ---
//   useEffect(() => {
//     if (state === "revealing") {
//       setRoundCounter((prev) => prev === 10 ? 1 : prev + 1);
//     }
//   }, [state]);

//   // countdown
//   useEffect(() => {
//     if (state !== "betting") return;
//     setWinningIndex(null); // clear highlight index at new round
//     setTimeLeft(10);
//     const t = setInterval(() => {
//       setTimeLeft(s => {
//         if (s <= 1) { clearInterval(t); setState("revealing"); }
//         return Math.max(0, s - 1);
//       });
//     }, 1000);
//     return () => clearInterval(t);
//   }, [state]);

//   // payout FX
//   function payout(w: FruitKey) {
//     const win = bets[w] * MULT[w];
//     if (win <= 0) return;
//     const from = { x: 0, y: 0 }; // Placeholder
//     const to = { x: 0, y: 0 }; // Placeholder
//     const ids = Array.from({ length: Math.min(10, Math.max(3, Math.floor(win / 1000))) }, () => uid());
//     const pack = ids.map(id => ({ id, from: { x: from.x + (Math.random() - 0.5) * 20, y: from.y + (Math.random() - 0.5) * 10 }, to: { x: to.x + (Math.random() - 0.5) * 8, y: to.y + (Math.random() - 0.5) * 8 } }));
//     setPayoutFlies(p => [...p, ...pack]);
//     setTimeout(() => setPayoutFlies(p => p.filter(x => !ids.includes(x.id))), 1100);
//     setBalance(v => v + win);
//     setRoundDetails({ winner: w, bet: bets[w], winAmount: win });
//     tip(`You won +${fmt(win)}`);
//   }

//   /* ========= SPIN ========= */
//   useEffect(() => {
//     if (state !== "revealing") return;

//     const nextWinner: FruitKey = pickWinner(WIN_CONFIG, bets, FRUITS);

//     // choose EXACT slice index among duplicates
//     const idxs = WHEEL_SLICES.map((f, i) => (f === nextWinner ? i : -1)).filter(i => i >= 0);
//     const targetIndex = idxs[Math.floor(Math.random() * idxs.length)];
//     setWinningIndex(targetIndex); // <-- store exact slice; use for gold lines

//     const settle = computeSettleAngle(wheelRot, targetIndex, 4);

//     (async () => {
//       await wheelControls.start({
//         rotate: settle - 8, rotateX: 6, rotateY: -4,
//         transition: { duration: 0.25, ease: [0.22, 0.9, 0.18, 1] }
//       });
//       await wheelControls.start({
//         rotate: settle, rotateX: 3, rotateY: -2,
//         transition: { duration: 0.9, ease: [0.2, 0.8, 0.15, 1] }
//       });

//       setWheelRot(settle);
//       setWinner(nextWinner);

//       setTimeout(() => {
//         payout(nextWinner);
//         setHistory(h => [nextWinner, ...h]);
//         setBets({ lemon: 0, watermelon: 0, apple: 0 });
//         wheelControls.start({ rotateX: 0, rotateY: 0, transition: { duration: 0.4 } });
//         setFlies([]);
//         setState("betting");
//       }, 1000);
//     })();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [state]);

//   // --- After Round Logic (including updating history and ranking) ---
//   useEffect(() => {
//     if (state !== "revealing" || !winner) return;
//     setHistory(prev => [...prev, winner]); // Store last 12 winners
//     setWinsByPlayer((prev) => {
//       const newWins = { ...prev };
//       newWins[winner] = (newWins[winner] || 0) + 1;
//       return newWins;
//     });

//     // Adding the round winner to the winners array
//     const roundWinnerEntry: RoundWinnerEntry = {
//       userId: "user123", // Replace with the actual user ID
//       name: "User Name", // Replace with the actual user name
//       bet: bets[winner],
//       win: bets[winner] * MULT[winner], // Calculate the win amount
//     };
//     setRoundWinners((prev) => [roundWinnerEntry, ...prev].slice(0, 10)); // Keep the last 10 winners
//     // Update ranking
//     setRanking((prevRanking) => {
//       const existingPlayer = prevRanking.find((player) => player.userId === roundWinnerEntry.userId);
//       if (existingPlayer) {
//         // Update the existing player's performance
//         existingPlayer.wins = (existingPlayer.wins || 0) + 1;
//         existingPlayer.amount = (existingPlayer.amount || 0) + roundWinnerEntry.win;
//       } else {
//         // New player
//         return [...prevRanking, roundWinnerEntry];
//       }
//       return [...prevRanking];
//     });
//     const nextWinner: FruitKey = pickWinner(WIN_CONFIG, bets, FRUITS);
//     setWinner(nextWinner);
//     setShowRoundWinners(true); // Show the winners modal after the round
//   }, [state, winner]);
//   // --- Round Winner Dialog ---
//   useEffect(() => {
//     if (state === "revealing") {
//       setShowWinnerDialog(true); // Show winner dialog
//     }
//   }, [state]);

//   // --- Ranking Dialog (After every 10 rounds) ---
//   useEffect(() => {
//     if (roundCounter === 1) {
//       setShowRankingDialog(true); // Show ranking dialog every 10 rounds
//     }
//   }, [roundCounter]);

//   console.log(history)

//   // Function to add a result to history
//   const addResultToHistory = (result: string) => {
//     setHistory((prevHistory) => {
//       const newHistory = [{ result }, ...prevHistory];
//       if (newHistory.length > MAX_HISTORY) {
//         newHistory.pop(); // Remove the oldest record if the history exceeds MAX_HISTORY
//       }
//       return newHistory;
//     });
//   };

//   // Simulate round result (for demonstration purposes)
//   const endRound = () => {
//     const randomResult = FRUITS[Math.floor(Math.random() * FRUITS.length)];
//     addResultToHistory(randomResult);
//   };

//   console.log(history)
//   // History Modal Component
//   const HistoryModal = (
//     <motion.div
//       initial={{ opacity: 0 }}
//       animate={{ opacity: 1 }}
//       exit={{ opacity: 0 }}
//       className="fixed inset-0 bg-black/60 backdrop-blur-sm grid place-items-center z-40"
//     >
//       <div className="w-[90%] max-w-lg rounded-2xl bg-white p-4 text-black shadow-2xl">
//         <div className="text-lg font-semibold mb-4">Result History</div>
//         <div className="grid grid-cols-5 gap-4 overflow-y-auto max-h-80">
//           {history.map((record, index) => (
//             <div key={index} className="flex justify-center items-center text-xl">
//               {EMOJI[record]}
//             </div>
//           ))}
//         </div>
//         <button
//           onClick={() => setShowHistoryModal(false)}
//           className="mt-4 w-full p-2 bg-blue-500 text-white rounded-xl"
//         >
//           Close
//         </button>
//       </div>
//     </motion.div>
//   );
//   /* ========= RENDER ========= */
//   return (
//     <div ref={frameRef} className="w-full h-full flex items-end justify-center overflow-hidden">
//       <style>{`
//         @keyframes orbShine { 0%,100%{ transform: translateY(0); opacity:.55 } 50%{ transform: translateY(1px); opacity:.9 } }
//         .frost { backdrop-filter: blur(10px) saturate(1.15); }
//       `}</style>

//       <div style={{ width: BASE_W, height: BASE_H, transform: `scale(${scale})`, transformOrigin: "bottom center" }}>
//         <div ref={pageRef} className="relative w-[360px] h-[700px] overflow-hidden">
//           {/* BG */}
//           <div className="absolute inset-0">
//             <img src={BG_URL} alt="bg" className="w-full h-full object-cover scale-[1.05]"
//               style={{ filter: "blur(6px) saturate(1.08) brightness(1.05)" }} />
//             <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(255,255,255,.2) 0, rgba(255,255,255,0) 25%, rgba(0,0,0,0) 70%, rgba(0,0,0,.08) 100%)" }} />
//           </div>

//           {/* TITLE */}
//           <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10">
//             <div className="relative px-8 py-[10px] rounded-full text-white font-extrabold text-[16px] tracking-wide"
//               style={{ background: "linear-gradient(180deg,#bf3af3,#9222ce)", border: "3px solid rgba(255,215,128,.9)", boxShadow: "0 8px 24px rgba(0,0,0,.35), inset 0 2px 0 rgba(255,255,255,.35)", textShadow: "0 2px 0 rgba(98,0,140,.6)" }}>
//               FRUIT LOOPS
//               <span className="absolute -left-6 top-1/2 -translate-y-1/2 w-0 h-0"
//                 style={{ borderTop: "14px solid transparent", borderBottom: "14px solid transparent", borderRight: "14px solid #f9c45c", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.25))" }} />
//               <span className="absolute -right-6 top-1/2 -translate-y-1/2 w-0 h-0"
//                 style={{ borderTop: "14px solid transparent", borderBottom: "14px solid transparent", borderLeft: "14px solid #f9c45c", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.25))" }} />
//             </div>
//           </div>

//           {/* SIDE BUTTONS */}
//           <div className="absolute left-3 top-20 grid gap-3 z-10">
//             {[{ icon: ArrowLeft }, { icon: HelpCircle }, { icon: Volume2 }].map(({ icon: Icon }, i) => (
//               <button key={i}
//                 onClick={() => {
//                   Icon === HelpCircle && setShowGameRules(true);
//                 }}
//                 className="grid place-items-center w-9 h-9 rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
//                 style={{ background: "linear-gradient(180deg,#c44fff,#8a25cc)", border: "2px solid rgba(255,220,170,.9)", boxShadow: "0 0 10px rgba(191,58,243,.5), inset 0 1px 0 rgba(255,255,255,.4), 0 6px 14px rgba(0,0,0,.25)" }}>
//                 <Icon size={18} strokeWidth={2.2} />
//               </button>
//             ))}
//           </div>
//           <div className="absolute right-3 top-20 grid gap-3 z-10">
//             {[{ icon: User }, { icon: BarChart3 }, { icon: ReceiptText }].map(({ icon: Icon }, i) => (
//               <button
//                 key={i}
//                 onClick={() => {
//                   Icon === BarChart3 && setShowLeaderboard(true);
//                   Icon === User && setShowRecord(true);
//                   Icon === ReceiptText && setShowHistoryModal(true);
//                 }}
//                 className="grid place-items-center w-9 h-9 rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
//                 style={{
//                   background: "linear-gradient(180deg, #c44fff, #8a25cc)",
//                   border: "2px solid rgba(255,220,170,.9)",
//                   boxShadow: "0 0 10px rgba(191,58,243,.5), inset 0 1px 0 rgba(255,255,255,.4), 0 6px 14px rgba(0,0,0,.25)"
//                 }}
//               >
//                 <Icon size={18} strokeWidth={2.2} />
//               </button>
//             ))}

//           </div>

//           {/* WHEEL */}
//           <div className="absolute left-1/2 -translate-x-1/2 top-[120px]">
//             <div className="relative w-56 h-56">
//               {/* Rim */}
//               <div className="absolute inset-0 rounded-full"
//                 style={{
//                   background: "radial-gradient(circle at 30% 25%, #ffe487 0 35%, #ffc64a 55%, #e98a13 75%, #b45a00 100%)",
//                   boxShadow: "0 14px 42px rgba(0,0,0,.35), inset 0 0 0 2px rgba(255,255,255,.35), inset 0 12px 20px rgba(255,255,255,.18)"
//                 }}>
//                 {Array.from({ length: 18 }).map((_, i) => (
//                   <div key={i} className="absolute rounded-full"
//                     style={{
//                       width: 5, height: 5, left: "50%", top: "50%", transform: `translate(-50%,-50%) rotate(${(360 / 18) * i}deg) translateY(-106px)`,
//                       background: "radial-gradient(circle at 30% 30%, #fff 0 25%, #f3b83b 26% 60%, #a85f08 61% 100%)"
//                     }} />
//                 ))}
//               </div>

//               {/* Disc (rotating) */}
//               <motion.div className="absolute inset-3 rounded-full overflow-hidden" animate={wheelControls}
//                 style={{
//                   background: "radial-gradient(140% 100% at 30% 20%, #8ac0ff 0 30%, #6ea6ff 55%, #4f86f7 100%)",
//                   boxShadow: "inset 0 3px 10px rgba(255,255,255,.6), inset 0 -8px 18px rgba(0,0,0,.35), inset 0 0 36px rgba(0,0,0,.22)"
//                 }}>

//                 {/* === SEPARATORS (highlight the slice under pointer) === */}
//                 {Array.from({ length: N }).map((_, i) => {
//                   // Prefer exact chosen slice after spin; otherwise compute from current rotation
//                   const idx = winningIndex ?? activeIndex;
//                   const isGold = i === idx || i === (idx + 1) % N;

//                   const bg = isGold && state == "revealing"
//                     ? "linear-gradient(180deg, #fff7cf 0%, #ffd868 35%, #ffb43b 65%, #a86c08 100%)"
//                     : "linear-gradient(180deg, #ffffff, #f2f2f2 50%, #dcdcdc)";
//                   const shadow = isGold
//                     ? "0 0 4px rgba(255,215,124,.95), 0 0 10px rgba(255,215,124,.7), inset 0 0 1px rgba(255,255,255,.9)"
//                     : "0 0 3px rgba(255,255,255,.7), inset 0 0 1px rgba(255,255,255,.6)";

//                   return (
//                     <div
//                       key={`sep-${i}`}
//                       className="absolute -rotate-90"
//                       style={{
//                         left: "50%",
//                         bottom: "50%",
//                         transform: `translateX(-50%) rotate(${i * SLICE_ANGLE}deg)`,
//                         transformOrigin: "bottom center",
//                         width: 2,
//                         height: "100%",
//                         borderRadius: 999,
//                         background: bg,
//                         boxShadow: shadow,
//                         transition: "box-shadow .25s ease, filter .25s ease",
//                       }}
//                     />
//                   );
//                 })}

//                 {/* Fruit icons (centered per slice) */}
//                 {WHEEL_SLICES.map((k, i) => {
//                   const centerA = i * SLICE_ANGLE + SLICE_ANGLE / 2;
//                   return (
//                     <div key={i} className="absolute inset-0">
//                       <div className="absolute text-3xl z-20"
//                         style={{
//                           left: "50%", top: "50%",
//                           transform: `translate(-50%,-50%) rotate(${centerA}deg) translate(70px) rotate(${-90}deg)`
//                         }}
//                         aria-label={k} title={k}>
//                         {EMOJI[k]}
//                       </div>
//                     </div>
//                   );
//                 })}
//               </motion.div>

//               {/* Center Timer + Pointer (fixed) */}
//               <div className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2">
//                 <div className="w-16 h-16 rounded-full grid place-items-center text-amber-900 font-black text-3xl relative"
//                   style={{
//                     background: "radial-gradient(circle at 35% 30%, #fff2c1 0 18%, #ffd45e 19% 52%, #ffb02e 53% 75%, #d8790a 100%)",
//                     border: "4px solid #fff", boxShadow: "0 10px 24px rgba(0,0,0,.35), inset 0 2px 8px rgba(255,255,255,.6), inset 0 -8px 16px rgba(0,0,0,.25)"
//                   }}>
//                   {state === "betting" ? timeLeft : ""}
//                   <div className="absolute top-2 left-3 right-3 h-1/3 rounded-[999px] pointer-events-none"
//                     style={{ background: "linear-gradient(180deg, rgba(255,255,255,.8), rgba(255,255,255,.35) 40%, rgba(255,255,255,0))", mixBlendMode: "screen" }} />
//                 </div>
//                 <div className="absolute left-1/2 -translate-x-1/2 -bottom-4 w-0 h-0"
//                   style={{ borderLeft: "12px solid transparent", borderRight: "12px solid transparent", borderTop: "16px solid #ffb02e", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))" }} />
//               </div>
//             </div>
//           </div>
//           {/* reound & ping */}
//           <div className="absolute left-1/2 -translate-x-1/2 top-[360px] w-[332px] z-10 flex justify-between items-center">
//             {/* Round Info */}
//             <div className="text-white font-semibold text-sm tracking-wide">
//               Round: <span className="text-amber-300">{roundCounter}</span>
//             </div>

//             {/* Connection Info */}
//             <div className="flex items-center justify-center gap-1 p-1 bg-amber-300/50 rounded-full shadow-lg text-green-500">
//               <Wifi className="" size={16} />
//               <span className="text-xs font-medium">460ms</span>
//             </div>
//           </div>

//           {/* RESULT STRIP */}
//           <div className="absolute left-1/2 -translate-x-1/2 top-[390px] w-[332px] z-10">
//             <div className="px-3 py-2 rounded-2xl frost"
//               style={{ background: "rgba(180,220,110,.22)", border: "1px solid rgba(255,255,255,.6)", boxShadow: "0 8px 20px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.5)" }}>
//               <div className="flex items-center gap-2 text-sm">
//                 <span className="text-white/90 drop-shadow">Result:</span>
//                 <div className="flex gap-2 overflow-hidden">
//                   {history.length ? history.map((f, idx) => (
//                     <div key={idx} className="px-2 h-6 rounded-full grid place-items-center"
//                       style={{ background: "linear-gradient(180deg,#fff,#f0f5ff)", border: "1px solid #ffffff" }}>
//                       <span>{EMOJI[f]}</span>
//                     </div>
//                   )) : <span className="text-black/50 text-xs">—</span>}
//                 </div>
//               </div>
//             </div>
//           </div>

//           {/* BET CARDS */}
//           <BetsPanel
//             FRUITS={FRUITS}
//             COLORS={COLORS}
//             EMOJI={EMOJI}
//             MULT={MULT}
//             bets={bets}
//             fmt={fmt}
//             onPlace={onPlace}
//             betCardRef={betCardRef}
//             selectedChip={selectedChip}
//           />

//           {/* BOTTOM BAR */}
//           <BottomBar
//             balance={balance}
//             balanceRef={balanceRef}
//             CHIPS={CHIPS}
//             CHIP_COLORS={CHIP_COLORS}
//             selectedChip={selectedChip}
//             setSelectedChip={setSelectedChip}
//             chipRefs={chipRefs}
//             fmt={fmt}
//           />

//           {/* COIN FX */}
//           <FxLayer flies={flies} payoutFlies={payoutFlies} />

//           {/* TOAST */}
//           <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-16">
//             <AnimatePresence>
//               {toast && (
//                 <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }}
//                   className="px-3 py-1 rounded-full text-white text-[12px] font-semibold"
//                   style={{ background: "linear-gradient(180deg,#1d4ed8,#2563eb)", boxShadow: "0 10px 20px rgba(0,0,0,.25)" }}>
//                   {toast}
//                 </motion.div>
//               )}
//             </AnimatePresence>
//           </div>
//         </div>
//         {/* Ranking Dialog */}
//         <LeaderboardModal
//           open={showLeaderboard}
//           onClose={() => {
//             setShowLeaderboard(false);
//             setIntermissionSec(undefined);
//           }}
//           onStartNow={() => setIntermissionSec(0)}
//           intermissionSec={intermissionSec}
//           ranking={ranking}
//           user="user123"
//         />
//         <GameRules open={showGameRules} onClose={() => setShowGameRules(false)} />
//         <Record records={records} open={showRecord} onClose={() => setShowRecord(false)} />

//         {/* Show History Modal */}
//         <History history={history} open={showHistoryModal} onClose={() => setShowHistoryModal(false)} />

//         {/* Round Winner Dialog */}
//         <RoundWinnersModal
//           open={showRoundWinners}
//           onClose={() => setShowRoundWinners(false)}
//           entries={roundWinners}
//           meId={"user" + new Date().toDateString()} // Pass actual user ID here
//         />
//       </div>
//     </div>
//   );
// }

// /* ==== Small presentational sub-fns (inline for single-file; not separate components) ==== */
// function BetsPanel({ FRUITS, COLORS, EMOJI, MULT, bets, fmt, onPlace, betCardRef, selectedChip }: any) {
//   return (
//     <div className="absolute left-1/2 -translate-x-1/2 top-[460px] w-[340px]">
//       <div className="rounded-3xl p-5 frost"
//         style={{ background: "rgba(140,220,255,.25)", border: "1px solid rgba(255,255,255,.7)", boxShadow: "0 10px 30px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.6)" }}>
//         <div className="grid grid-cols-3 gap-3">
//           {FRUITS.map((k: FruitKey, idx: number) => {
//             const cardGrad = [
//               "linear-gradient(180deg,#ffe6a3,#ffc86a)",
//               "linear-gradient(180deg,#b9f1c7,#61d38b)",
//               "linear-gradient(180deg,#ffb2a6,#ff6a57)",
//             ][idx];
//             return (
//               <div key={k} ref={betCardRef[k]} className="relative rounded-2xl border text-center pt-5 pb-3"
//                 style={{ background: cardGrad, borderColor: "rgba(255,215,128,.9)", boxShadow: "0 10px 18px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.8)" }}>
//                 <div className="absolute inset-0 flex items-center justify-center pointer-events-none"
//                   style={{ fontSize: "4rem", opacity: 0.12, color: COLORS[k], filter: "blur(2px)", transform: "translateY(8px)" }}>
//                   {EMOJI[k]}
//                 </div>
//                 <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full grid place-items-center z-20"
//                   style={{ background: "#ffffff", border: "2px solid rgba(255,215,128,.9)", boxShadow: "0 6px 12px rgba(0,0,0,.25)" }}>
//                   <span className="text-lg">{EMOJI[k]}</span>
//                 </div>
//                 <div className="relative">
//                   <div className="text-base font-extrabold" style={{ color: COLORS[k] }}>{fmt(bets[k])}</div>
//                   <div className="mt-1 text-2xl font-black text-amber-900">X{MULT[k]}</div>
//                   <div className="text-xs text-black/70">You: {fmt(bets[k])}</div>
//                 </div>
//                 <button onClick={() => onPlace(k)} className="absolute inset-0 rounded-2xl" title={`Bet ${selectedChip} on ${k}`} />
//               </div>
//             );
//           })}
//         </div>
//       </div>
//     </div>
//   );
// }

// function BottomBar({ balance, balanceRef, CHIPS, CHIP_COLORS, selectedChip, setSelectedChip, chipRefs, fmt }: any) {
//   return (
//     <div className="absolute left-1/2 -translate-x-1/2 bottom-3 w-[340px]">
//       <div className="flex items-center gap-3">
//         <div ref={balanceRef} className="flex  items-center gap-2 px-2 py-1 rounded-xl text-sm frost"
//           style={{ background: "rgba(255,255,255,.7)", border: "1px solid #fff", boxShadow: "0 6px 16px rgba(0,0,0,.15)" }}>
//           <div className="w-7 h-7 rounded-full grid place-items-center bg-white border">👤</div>
//           <div>
//             <div className="font-semibold text-purple-800">Samuel</div>
//             <div className="text-pink-700 font-black">💰 {fmt(balance)}</div>
//           </div>
//         </div>

//         <div className="flex-1 flex justify-end gap-2">
//           {CHIPS.map((v: number) => {
//             const c = CHIP_COLORS[v];
//             return (
//               <button key={v}
//                 ref={(el: HTMLButtonElement | null) => { chipRefs.current[v] = el; return; }}
//                 onClick={() => setSelectedChip(v)}
//                 className={`w-12 h-12 rounded-full grid place-items-center font-black text-sm ${selectedChip === v ? "ring-4 ring-yellow-300" : ""}`}
//                 style={{ background: `radial-gradient(circle at 50% 35%, #fff 0 24%, ${c.inner} 25% 60%, ${c.base} 61% 100%)`, border: `3px solid ${c.border}`, boxShadow: "0 8px 18px rgba(0,0,0,.25)" }}
//                 title={`${v}`}>
//                 <div className="w-9 h-9 rounded-full grid place-items-center bg-white border text-sky-900">
//                   {v >= 1000 ? v / 1000 + "K" : v}
//                 </div>
//               </button>
//             );
//           })}
//         </div>
//       </div>
//     </div>
//   );
// }

// function FxLayer({ flies, payoutFlies }: any) {
//   return (
//     <>
//       <div className="pointer-events-none absolute inset-0 z-50">
//         <AnimatePresence>
//           {flies.map((f: any) => (
//             <motion.div key={f.id}
//               initial={{ x: f.from.x, y: f.from.y, opacity: 0, scale: 0.9 }}
//               animate={{ x: f.to.x, y: f.to.y, opacity: 1, scale: 1, rotate: 360 }}
//               exit={{ opacity: 1, scale: 1 }}
//               transition={{ type: "spring", stiffness: 240, damping: 20 }}
//               className="absolute">
//               <Coin />
//             </motion.div>
//           ))}
//         </AnimatePresence>
//       </div>
//       <div className="pointer-events-none absolute inset-0 z-50">
//         <AnimatePresence>
//           {payoutFlies.map((f: any) => (
//             <motion.div key={f.id}
//               initial={{ x: f.from.x, y: f.from.y, opacity: 0, scale: 0.9 }}
//               animate={{ x: f.to.x, y: f.to.y, opacity: 1, scale: 1, rotate: 360 }}
//               exit={{ opacity: 0, scale: 0.7 }}
//               transition={{ type: "spring", stiffness: 240, damping: 20 }}
//               className="absolute">
//               <Coin />
//             </motion.div>
//           ))}
//         </AnimatePresence>
//       </div>
//     </>
//   );
// }

// /* ========= Tiny Coin ========= */
// function Coin() {
//   return (
//     <div className="w-5 h-5 rounded-full border shadow-md flex items-center justify-center"
//       style={{ background: "radial-gradient(circle at 40% 30%, #fde68a, #fbbf24 55%, #f59e0b)", borderColor: "#fbbf24" }}>
//       <div className="w-5 h-5 rounded-full flex items-center justify-center"
//         style={{ background: "radial-gradient(circle at 40% 30%, #fff3c4, #fcd34d 60%, #fbbf24)", border: "1px solid #facc15" }}>
//         <span className="text-amber-900 text-[5px] font-extrabold">$</span>
//       </div>
//     </div>
//   );
// }

//////

// import React, { useCallback, useEffect, useRef, useState } from "react";
// import { motion, AnimatePresence, useAnimation } from "framer-motion";
// import { ArrowLeft, HelpCircle, Volume2, User, BarChart3, ReceiptText, Wifi } from "lucide-react";
// import type { RoundWinnerEntry } from "./RoundWinnersModal";
// import RoundWinnersModal from "./RoundWinnersModal";
// import type { RankItem } from "./LeaderboardModal";
// import LeaderboardModal from "./LeaderboardModal";
// import type { RecordEntry } from "./Record";
// import Record from "./Record";
// import History from "./History";
// import GameRules from "./GameRules";
// import SettingsDialog from "./SettingsDialog";

// /* ========= CONFIG ========= */
// const BASE_W = 360;
// const BASE_H = 700;
// const BG_URL = "/fruitsbg-image.jpg";

// type FruitKey = "lemon" | "watermelon" | "apple";
// const FRUITS: FruitKey[] = ["lemon", "watermelon", "apple"];

// // 6 slices, clockwise starting at 0deg (to the RIGHT)
// const WHEEL_SLICES: FruitKey[] = ["apple", "lemon", "watermelon", "apple", "lemon", "watermelon"];
// const N = WHEEL_SLICES.length;
// const SLICE_ANGLE = 360 / N;

// // Pointer fixed at bottom
// const POINTER_DEG = 270;
// // tiny nudge for art alignment if needed
// const CALIBRATION_DEG = 0;

// const EMOJI: Record<FruitKey, string> = { lemon: "🍋", watermelon: "🍉", apple: "🍎" };
// const COLORS: Record<FruitKey, string> = { lemon: "#facc15", watermelon: "#22c55e", apple: "#ef4444" };
// const MULT: Record<FruitKey, number> = { lemon: 3, watermelon: 3, apple: 3 };

// const CHIPS = [100, 500, 1000, 5000] as const;
// const CHIP_COLORS: Record<(typeof CHIPS)[number], { base: string; border: string; inner: string }> = {
//   100: { base: "#35c97d", border: "#d5ffe9", inner: "#dfffee" },
//   500: { base: "#3fa7ff", border: "#d6edff", inner: "#e8f5ff" },
//   1000: { base: "#ff8a2b", border: "#ffe3c8", inner: "#fff2e7" },
//   5000: { base: "#ff4fb8", border: "#ffd2ef", inner: "#ffe8f7" },
// };

// /* ========= WIN LOGIC ========= */
// type WinMode = "uniform" | "fixed" | "weightedByBets" | "inverseBets" | "pity" | "seeded";
// type WinConfig = { mode: WinMode; fixed?: Partial<Record<FruitKey, number>>; pityBoost?: number; seed?: number };

// const WIN_CONFIG: WinConfig = {
//   mode: "fixed",
//   fixed: { lemon: 0.5, watermelon: 0.3, apple: 0.4 },
// };

// export type Prefs = {
//   master: number;
//   bet: number;
//   reveal: number;
//   win: number;
//   bg: number;
// };

// const MAX_HISTORY = 40; // Maximum number of history records to keep
// const PREFS_KEY = "soundPrefsWheelV1";

// // Sounds
// const SND_BET = "/mixkit-clinking-coins-1993.wav";
// const SND_SPIN = "/mixkit-fast-bike-wheel-spin.wav"; // spin sound
// const SND_WIN = "/mixkit-ethereal-fairy-win-sound-2019.wav";
// const SND_BG_LOOP = "/background-music-minecraftgaming-405001.mp3";

// const initialRecords: RecordEntry[] = [
//   { time: "1:15 PM", bet: 2000, result: "🍎", win: -2000 },
//   { time: "2:00 PM", bet: 500, result: "🍋", win: +750 },
//   { time: "3:45 PM", bet: 1500, result: "🍉", win: -1500 },
// ];

// /* ========= UTIL ========= */
// const uid = (() => { let i = 0; return () => `id_${Date.now().toString(36)}_${i++}`; })();

// function useScale(ref: React.RefObject<HTMLDivElement>) {
//   const [scale, setScale] = useState(1);
//   useEffect(() => {
//     const el = ref.current; if (!el) return;
//     const ro = new ResizeObserver(() => {
//       const r = el.getBoundingClientRect();
//       const s = Math.min(r.width / BASE_W, r.height / BASE_H);
//       setScale(Math.max(0.1, Math.min(1, s)));
//     });
//     ro.observe(el);
//     return () => ro.disconnect();
//   }, [ref]);
//   return scale;
// }
// function centerOf(page: HTMLElement | null, el: HTMLElement | null) {
//   if (!page || !el) return { x: 0, y: 0 };
//   const pr = page.getBoundingClientRect();
//   const er = el.getBoundingClientRect();
//   return { x: er.left - pr.left + er.width / 2, y: er.top - pr.top + er.height / 2 };
// }
// function fmt(n: number) { if (n >= 1_000_000) return Math.round(n / 1_000_000) + "M"; if (n >= 1_000) return Math.round(n / 1_000) + "K"; return n.toString(); }
// function mulberry32(seed: number) { return () => { let t = (seed += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// function rngPickWeighted<T extends string>(weights: Record<T, number>, rng: () => number = Math.random): T {
//   const entries = Object.entries(weights) as [T, number][]; const total = entries.reduce((s, [, w]) => s + Math.max(0, w), 0);
//   if (total <= 0) return entries[~~(rng() * entries.length)][0];
//   let r = rng() * total; for (const [k, w] of entries) { const v = Math.max(0, w); if ((r -= v) <= 0) return k; }
//   return entries[entries.length - 1][0];
// }
// function normalizeProbs<T extends string>(p: Partial<Record<T, number>>, keys: T[]): Record<T, number> {
//   const base: Record<T, number> = Object.fromEntries(keys.map(k => [k, 0])) as any;
//   for (const k of keys) base[k] = Math.max(0, p[k] ?? 0);
//   const sum = keys.reduce((s, k) => s + base[k], 0);
//   if (sum <= 0) keys.forEach(k => (base[k] = 1)); else keys.forEach(k => (base[k] = base[k] / sum));
//   return base;
// }
// function pickWinner(cfg: WinConfig, bets: Record<FruitKey, number>, fruits: FruitKey[], rng: () => number = Math.random): FruitKey {
//   const keys = fruits as FruitKey[];
//   switch (cfg.mode) {
//     case "uniform": return keys[~~(rng() * keys.length)];
//     case "fixed": { const p = normalizeProbs(cfg.fixed ?? {}, keys); return rngPickWeighted(p, rng); }
//     case "weightedByBets": { const max = Math.max(...keys.map(k => bets[k]), 1); const weights = Object.fromEntries(keys.map(k => [k, 1 + Math.round(5 * (bets[k] / max))])) as Record<FruitKey, number>; return rngPickWeighted(weights, rng); }
//     case "inverseBets": { const total = keys.reduce((s, k) => s + (bets[k] + 1), 0); const weights = Object.fromEntries(keys.map(k => [k, total - (bets[k] + 1) + 1])) as Record<FruitKey, number>; return rngPickWeighted(weights, rng); }
//     case "pity": { const boost = Math.max(0, cfg.pityBoost ?? 0.5); const weights = Object.fromEntries(keys.map(k => [k, 1 + (bets[k] > 0 ? boost : 0)])) as Record<FruitKey, number>; return rngPickWeighted(weights, rng); }
//     case "seeded": { const seededRng = mulberry32(cfg.seed ?? Date.now()); return keys[~~(seededRng() * keys.length)]; }
//     default: return keys[~~(rng() * keys.length)];
//   }
// }

// /* ========= ANGLE MATH ========= */
// function computeSettleAngle(current: number, targetIndex: number, minSpins = 4) {
//   const center = targetIndex * SLICE_ANGLE + SLICE_ANGLE / 2 + CALIBRATION_DEG;
//   const rawIdeal = POINTER_DEG - center;
//   const settle = rawIdeal + 360 * Math.ceil((current + minSpins * 360 - rawIdeal) / 360);
//   return settle;
// }

// /* ========= MAIN ========= */
// export default function FruitLoopsGame() {
//   const frameRef = useRef<HTMLDivElement>(null);
//   const scale = useScale(frameRef);
//   const pageRef = useRef<HTMLDivElement>(null);

//   const [balance, setBalance] = useState(63000);
//   const [selectedChip, setSelectedChip] = useState<(typeof CHIPS)[number]>(CHIPS[0]);
//   const [bets, setBets] = useState<Record<FruitKey, number>>({ lemon: 0, watermelon: 0, apple: 0 });
//   const [history, setHistory] = useState<RecordEntry[]>([]);
//   const [showHistoryModal, setShowHistoryModal] = useState(false); // Control the modal visibility
//   const [showGameRules, setShowGameRules] = useState(false);
//   const [winsByPlayer, setWinsByPlayer] = useState<Record<string, number>>({});
//   const [roundCounter, setRoundCounter] = useState(1); // Round counter
//   const [intermissionSec, setIntermissionSec] = useState<number | null>(null); // Intermission timer state
//   const [state, setState] = useState<"betting" | "revealing">("betting");
//   const [timeLeft, setTimeLeft] = useState(10);
//   const [showWinnerDialog, setShowWinnerDialog] = useState(false); // Round winner dialog state
//   const [showLeaderboard, setShowLeaderboard] = useState(false); // Show leaderboard modal
//   const [showRecord, setShowRecord] = useState(false);
//   const [showRankingDialog, setShowRankingDialog] = useState(false); // Ranking dialog state
//   const [showRoundWinners, setShowRoundWinners] = useState(false); // State for showing the Round Winners Modal
//   // settings panel
//   const [settingsOpen, setSettingsOpen] = useState(false);
//   const [roundDetails, setRoundDetails] = useState({ winner: "", bet: 0, winAmount: 0 }); // For winner dialog
//   const [roundWinners, setRoundWinners] = useState<RoundWinnerEntry[]>([]);
//   const [records, setRecords] = useState<RecordEntry[]>(initialRecords);  // Store game records
//   const [ranking, setRanking] = useState<RankItem[]>([]);
//   const [winner, setWinner] = useState<FruitKey | null>(null);
//   const [winningIndex, setWinningIndex] = useState<number | null>(null);
//   const [toast, setToast] = useState<string | null>(null);
//   const tip = (msg: string, ms = 1200) => { setToast(msg); setTimeout(() => setToast(null), ms); };

//   const wheelControls = useAnimation();
//   const [wheelRot, setWheelRot] = useState(0);
//   // ——— Sounds
//   const [prefs, setPrefs] = useState<Prefs>({
//     master: 1,
//     bet: 1,
//     reveal: 1,
//     win: 1,
//     bg: 1,
//   });
//   const [audioReady, setAudioReady] = useState(false);
//   const betAudioRef = useRef<HTMLAudioElement | null>(null);
//   const spinAudioRef = useRef<HTMLAudioElement | null>(null);
//   const winAudioRef = useRef<HTMLAudioElement | null>(null);
//   const bgAudioRef = useRef<HTMLAudioElement | null>(null);

//   const [payoutFlies, setPayoutFlies] = useState<Array<{ id: string, from: { x: number, y: number }, to: { x: number, y: number } }>>([]);
//   // <-- exact slice index chosen this round

//   // active index from current rotation (fallback while not revealing)
//   const activeIndex = (() => {
//     const norm = ((POINTER_DEG - wheelRot) % 360 + 360) % 360;
//     return Math.floor((norm + SLICE_ANGLE / 2) / SLICE_ANGLE) % N;
//   })();

//   const balanceRef = useRef<HTMLDivElement>(null);
//   const betCardRef: Record<FruitKey, React.RefObject<HTMLDivElement | null>> = {
//     lemon: useRef<HTMLDivElement>(null),
//     watermelon: useRef<HTMLDivElement>(null),
//     apple: useRef<HTMLDivElement>(null),
//   };
//   const chipRefs = useRef<Record<number, HTMLButtonElement | null>>({});

//   // Play multiple bet sounds independently
//   const playBetSound = useCallback(() => {
//     if (!audioReady) return;
//     const audio = new Audio(SND_BET);
//     audio.volume = 0.6;
//     audio.play().catch(() => { });
//   }, [audioReady]);

//   /* ========= COIN FX ========= */
//   type Fly = { id: string; from: { x: number; y: number }; to: { x: number; y: number }; delay?: number; };
//   const [flies, setFlies] = useState<Fly[]>([]);
//   function addCoinBurst(from: { x: number; y: number }, to: { x: number; y: number }, count = 3) {
//     const pack: Fly[] = Array.from({ length: count }, (_, i) => {
//       const jx = (Math.random() - 0.5) * 22; const jy = (Math.random() - 0.5) * 14;
//       const delay = i * 0.03 + Math.random() * 0.04;
//       return { id: uid(), from, to: { x: to.x + jx, y: to.y + jy }, delay };
//     });
//     setFlies(f => [...f, ...pack].slice(-200));
//   }

//   const onPlace = (k: FruitKey) => {
//     if (state !== "betting") return tip("Wait for next round");
//     if (selectedChip > balance) return tip("Not enough coins");
//     playBetSound();
//     const from = chipRefs.current[selectedChip] ? centerOf(pageRef.current, chipRefs.current[selectedChip]) : { x: BASE_W / 2, y: BASE_H - 60 };
//     const to = centerOf(pageRef.current, betCardRef[k].current);
//     const count = Math.max(1, Math.min(10, Math.round(selectedChip / 200)));
//     addCoinBurst(from, to, count);
//     setBets(s => ({ ...s, [k]: s[k] + selectedChip }));
//     setBalance(v => v - selectedChip);
//     betAudioRef.current?.play().catch(() => { });
//   };

//   // initial orient slice 0 under pointer
//   useEffect(() => {
//     const settle0 = computeSettleAngle(0, 0, 0);
//     setWheelRot(settle0);
//     wheelControls.set({ rotate: settle0 });
//   }, []);

//   // --- Round Counter Logic ---
//   useEffect(() => {
//     if (state === "revealing") {
//       setRoundCounter((prev) => prev === 10 ? 1 : prev + 1);
//     }
//   }, [state]);

//   useEffect(() => {
//     betAudioRef.current = new Audio(SND_BET);
//     spinAudioRef.current = new Audio(SND_SPIN);
//     winAudioRef.current = new Audio(SND_WIN);
//     bgAudioRef.current = new Audio(SND_BG_LOOP);
//     setAudioReady(true);

//     if (bgAudioRef.current) {
//       bgAudioRef.current.loop = true; // loop background music
//       bgAudioRef.current.volume = 0.09; // adjust volume as needed
//       bgAudioRef.current.play().catch(() => {
//         // Some browsers block autoplay; can play after first user interaction
//         console.log("BG audio autoplay blocked, will play after user interaction");
//       });
//     }
//   }, []);

//   // countdown
//   useEffect(() => {
//     if (state !== "betting") return;
//     setWinningIndex(null); // clear highlight index at new round
//     setTimeLeft(10);
//     const t = setInterval(() => {
//       setTimeLeft(s => {
//         if (s <= 1) { clearInterval(t); setState("revealing"); }
//         return Math.max(0, s - 1);
//       });
//     }, 1000);
//     return () => clearInterval(t);
//   }, [state]);

//   // payout FX
//   function payout(w: FruitKey) {
//     const win = bets[w] * MULT[w];
//     if (win <= 0) return;
//     const from = { x: 0, y: 0 }; // Placeholder
//     const to = { x: 0, y: 0 }; // Placeholder
//     const ids = Array.from({ length: Math.min(10, Math.max(3, Math.floor(win / 1000))) }, () => uid());
//     const pack = ids.map(id => ({ id, from: { x: from.x + (Math.random() - 0.5) * 20, y: from.y + (Math.random() - 0.5) * 10 }, to: { x: to.x + (Math.random() - 0.5) * 8, y: to.y + (Math.random() - 0.5) * 8 } }));
//     setPayoutFlies(p => [...p, ...pack]);
//     setTimeout(() => setPayoutFlies(p => p.filter(x => !ids.includes(x.id))), 1100);
//     setBalance(v => v + win);
//     setRoundDetails({ winner: w, bet: bets[w], winAmount: win });
//       if (winAudioRef.current) { winAudioRef.current.currentTime = 0; winAudioRef.current.play(); }
//     tip(`You won +${fmt(win)}`);
//   }

//   /* ========= SPIN ========= */
//   useEffect(() => {
//     if (state !== "revealing") return;

//     const nextWinner: FruitKey = pickWinner(WIN_CONFIG, bets, FRUITS);

//     // choose EXACT slice index among duplicates
//     const idxs = WHEEL_SLICES.map((f, i) => (f === nextWinner ? i : -1)).filter(i => i >= 0);
//     const targetIndex = idxs[Math.floor(Math.random() * idxs.length)];
//     setWinningIndex(targetIndex); // <-- store exact slice; use for gold lines

//     const settle = computeSettleAngle(wheelRot, targetIndex, 4);

//     (async () => {
//       spinAudioRef.current?.play().catch(() => { }); // play spin sound
//       await wheelControls.start({
//         rotate: settle - 8, rotateX: 6, rotateY: -4,
//         transition: { duration: 3, ease: [0.22, 0.9, 0.18, 1] }
//       });
//       await wheelControls.start({
//         rotate: settle, rotateX: 3, rotateY: -2,
//         transition: { duration: 3, ease: [0.2, 0.8, 0.15, 1] }
//       });

//       setWheelRot(settle);
//       setWinner(nextWinner);

//       setTimeout(() => {
//         payout(nextWinner);
//         setHistory(h => [nextWinner, ...h]);
//         setBets({ lemon: 0, watermelon: 0, apple: 0 });
//         wheelControls.start({ rotateX: 0, rotateY: 0, transition: { duration: 0.4 } });
//         setFlies([]);
//         setState("betting");
//       }, 1000);
//     })();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [state]);

//   // --- After Round Logic (including updating history and ranking) ---
//   useEffect(() => {
//     if (state !== "revealing" || !winner) return;
//     setHistory(prev => [...prev, winner]); // Store last 12 winners
//     setWinsByPlayer((prev) => {
//       const newWins = { ...prev };
//       newWins[winner] = (newWins[winner] || 0) + 1;
//       return newWins;
//     });

//     // Adding the round winner to the winners array
//     const roundWinnerEntry: RoundWinnerEntry = {
//       userId: "user123", // Replace with the actual user ID
//       name: "User Name", // Replace with the actual user name
//       bet: bets[winner],
//       win: bets[winner] * MULT[winner], // Calculate the win amount
//     };
//     setRoundWinners((prev) => [roundWinnerEntry, ...prev].slice(0, 10)); // Keep the last 10 winners
//     // Update ranking
//     setRanking((prevRanking) => {
//       const existingPlayer = prevRanking.find((player) => player.userId === roundWinnerEntry.userId);
//       if (existingPlayer) {
//         // Update the existing player's performance
//         existingPlayer.wins = (existingPlayer.wins || 0) + 1;
//         existingPlayer.amount = (existingPlayer.amount || 0) + roundWinnerEntry.win;
//       } else {
//         // New player
//         return [...prevRanking, roundWinnerEntry];
//       }
//       return [...prevRanking];
//     });
//     const nextWinner: FruitKey = pickWinner(WIN_CONFIG, bets, FRUITS);
//     setWinner(nextWinner);
//     setShowRoundWinners(true); // Show the winners modal after the round
//   }, [state, winner]);
//   // --- Round Winner Dialog ---

//   // --- Ranking Dialog (After every 10 rounds) ---
//   useEffect(() => {
//     if (roundCounter === 1) {
//       setShowRankingDialog(true); // Show ranking dialog every 10 rounds
//     }
//   }, [roundCounter]);

//   console.log(history)

//   // Function to add a result to history
//   const addResultToHistory = (result: string) => {
//     setHistory((prevHistory) => {
//       const newHistory = [{ result }, ...prevHistory];
//       if (newHistory.length > MAX_HISTORY) {
//         newHistory.pop(); // Remove the oldest record if the history exceeds MAX_HISTORY
//       }
//       return newHistory;
//     });
//   };

//   // Simulate round result (for demonstration purposes)
//   const endRound = () => {
//     const randomResult = FRUITS[Math.floor(Math.random() * FRUITS.length)];
//     addResultToHistory(randomResult);
//   };

//   console.log(history)

//   /* ========= RENDER ========= */
//   return (
//     <div ref={frameRef} className="w-full h-full flex items-end justify-center overflow-hidden">
//       <style>{`
//         @keyframes orbShine { 0%,100%{ transform: translateY(0); opacity:.55 } 50%{ transform: translateY(1px); opacity:.9 } }
//         .frost { backdrop-filter: blur(10px) saturate(1.15); }
//       `}</style>

//       <div style={{ width: BASE_W, height: BASE_H, transform: `scale(${scale})`, transformOrigin: "bottom center" }}>
//         <div ref={pageRef} className="relative w-[360px] h-[700px] overflow-hidden">
//           {/* BG */}
//           <div className="absolute inset-0">
//             <img src={BG_URL} alt="bg" className="w-full h-full object-cover scale-[1.05]"
//               style={{ filter: "blur(6px) saturate(1.08) brightness(1.05)" }} />
//             <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(255,255,255,.2) 0, rgba(255,255,255,0) 25%, rgba(0,0,0,0) 70%, rgba(0,0,0,.08) 100%)" }} />
//           </div>

//           {/* TITLE */}
//           <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10">
//             <div className="relative px-8 py-[10px] rounded-full text-white font-extrabold text-[16px] tracking-wide"
//               style={{ background: "linear-gradient(180deg,#bf3af3,#9222ce)", border: "3px solid rgba(255,215,128,.9)", boxShadow: "0 8px 24px rgba(0,0,0,.35), inset 0 2px 0 rgba(255,255,255,.35)", textShadow: "0 2px 0 rgba(98,0,140,.6)" }}>
//               FRUIT LOOPS
//               <span className="absolute -left-6 top-1/2 -translate-y-1/2 w-0 h-0"
//                 style={{ borderTop: "14px solid transparent", borderBottom: "14px solid transparent", borderRight: "14px solid #f9c45c", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.25))" }} />
//               <span className="absolute -right-6 top-1/2 -translate-y-1/2 w-0 h-0"
//                 style={{ borderTop: "14px solid transparent", borderBottom: "14px solid transparent", borderLeft: "14px solid #f9c45c", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.25))" }} />
//             </div>
//           </div>

//           {/* SIDE BUTTONS */}
//           <div className="absolute left-3 top-20 grid gap-3 z-10">
//             {[{ icon: ArrowLeft }, { icon: HelpCircle }, { icon: Volume2 }].map(({ icon: Icon }, i) => (
//               <button key={i}
//                 onClick={() => {
//                   Icon === HelpCircle && setShowGameRules(true);
//                   Icon === Volume2 && setSettingsOpen(true);
//                 }}
//                 className="grid place-items-center w-9 h-9 rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
//                 style={{ background: "linear-gradient(180deg,#c44fff,#8a25cc)", border: "2px solid rgba(255,220,170,.9)", boxShadow: "0 0 10px rgba(191,58,243,.5), inset 0 1px 0 rgba(255,255,255,.4), 0 6px 14px rgba(0,0,0,.25)" }}>
//                 <Icon size={18} strokeWidth={2.2} />
//               </button>
//             ))}
//           </div>
//           <div className="absolute right-3 top-20 grid gap-3 z-10">
//             {[{ icon: User }, { icon: BarChart3 }, { icon: ReceiptText }].map(({ icon: Icon }, i) => (
//               <button
//                 key={i}
//                 onClick={() => {
//                   Icon === BarChart3 && setShowLeaderboard(true);
//                   Icon === User && setShowRecord(true);
//                   Icon === ReceiptText && setShowHistoryModal(true);
//                 }}
//                 className="grid place-items-center w-9 h-9 rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
//                 style={{
//                   background: "linear-gradient(180deg, #c44fff, #8a25cc)",
//                   border: "2px solid rgba(255,220,170,.9)",
//                   boxShadow: "0 0 10px rgba(191,58,243,.5), inset 0 1px 0 rgba(255,255,255,.4), 0 6px 14px rgba(0,0,0,.25)"
//                 }}
//               >
//                 <Icon size={18} strokeWidth={2.2} />
//               </button>
//             ))}

//           </div>

//           {/* WHEEL */}
//           <div className="absolute left-1/2 -translate-x-1/2 top-[120px]">
//             <div className="relative w-56 h-56">
//               {/* Rim */}
//               <div className="absolute inset-0 rounded-full"
//                 style={{
//                   background: "radial-gradient(circle at 30% 25%, #ffe487 0 35%, #ffc64a 55%, #e98a13 75%, #b45a00 100%)",
//                   boxShadow: "0 14px 42px rgba(0,0,0,.35), inset 0 0 0 2px rgba(255,255,255,.35), inset 0 12px 20px rgba(255,255,255,.18)"
//                 }}>
//                 {Array.from({ length: 18 }).map((_, i) => (
//                   <div key={i} className="absolute rounded-full"
//                     style={{
//                       width: 5, height: 5, left: "50%", top: "50%", transform: `translate(-50%,-50%) rotate(${(360 / 18) * i}deg) translateY(-106px)`,
//                       background: "radial-gradient(circle at 30% 30%, #fff 0 25%, #f3b83b 26% 60%, #a85f08 61% 100%)"
//                     }} />
//                 ))}
//               </div>

//               {/* Disc (rotating) */}
//               <motion.div className="absolute inset-3 rounded-full overflow-hidden" animate={wheelControls}
//                 style={{
//                   background: "radial-gradient(140% 100% at 30% 20%, #8ac0ff 0 30%, #6ea6ff 55%, #4f86f7 100%)",
//                   boxShadow: "inset 0 3px 10px rgba(255,255,255,.6), inset 0 -8px 18px rgba(0,0,0,.35), inset 0 0 36px rgba(0,0,0,.22)"
//                 }}>

//                 {/* === SEPARATORS (highlight the slice under pointer) === */}
//                 {Array.from({ length: N }).map((_, i) => {
//                   // Prefer exact chosen slice after spin; otherwise compute from current rotation
//                   const idx = winningIndex ?? activeIndex;
//                   const isGold = i === idx || i === (idx + 1) % N;

//                   const bg = isGold && state == "revealing"
//                     ? "linear-gradient(180deg, #fff7cf 0%, #ffd868 35%, #ffb43b 65%, #a86c08 100%)"
//                     : "linear-gradient(180deg, #ffffff, #f2f2f2 50%, #dcdcdc)";
//                   const shadow = isGold
//                     ? "0 0 4px rgba(255,215,124,.95), 0 0 10px rgba(255,215,124,.7), inset 0 0 1px rgba(255,255,255,.9)"
//                     : "0 0 3px rgba(255,255,255,.7), inset 0 0 1px rgba(255,255,255,.6)";

//                   return (
//                     <div
//                       key={`sep-${i}`}
//                       className="absolute -rotate-90"
//                       style={{
//                         left: "50%",
//                         bottom: "50%",
//                         transform: `translateX(-50%) rotate(${i * SLICE_ANGLE}deg)`,
//                         transformOrigin: "bottom center",
//                         width: 2,
//                         height: "100%",
//                         borderRadius: 999,
//                         background: bg,
//                         boxShadow: shadow,
//                         transition: "box-shadow .25s ease, filter .25s ease",
//                       }}
//                     />
//                   );
//                 })}

//                 {/* Fruit icons (centered per slice) */}
//                 {WHEEL_SLICES.map((k, i) => {
//                   const centerA = i * SLICE_ANGLE + SLICE_ANGLE / 2;
//                   return (
//                     <div key={i} className="absolute inset-0">
//                       <div className="absolute text-3xl z-20"
//                         style={{
//                           left: "50%", top: "50%",
//                           transform: `translate(-50%,-50%) rotate(${centerA}deg) translate(70px) rotate(${-90}deg)`
//                         }}
//                         aria-label={k} title={k}>
//                         {EMOJI[k]}
//                       </div>
//                     </div>
//                   );
//                 })}
//               </motion.div>

//               {/* Center Timer + Pointer (fixed) */}
//               <div className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2">
//                 <div className="w-16 h-16 rounded-full grid place-items-center text-amber-900 font-black text-3xl relative"
//                   style={{
//                     background: "radial-gradient(circle at 35% 30%, #fff2c1 0 18%, #ffd45e 19% 52%, #ffb02e 53% 75%, #d8790a 100%)",
//                     border: "4px solid #fff", boxShadow: "0 10px 24px rgba(0,0,0,.35), inset 0 2px 8px rgba(255,255,255,.6), inset 0 -8px 16px rgba(0,0,0,.25)"
//                   }}>
//                   {state === "betting" ? timeLeft : ""}
//                   <div className="absolute top-2 left-3 right-3 h-1/3 rounded-[999px] pointer-events-none"
//                     style={{ background: "linear-gradient(180deg, rgba(255,255,255,.8), rgba(255,255,255,.35) 40%, rgba(255,255,255,0))", mixBlendMode: "screen" }} />
//                 </div>
//                 <div className="absolute left-1/2 -translate-x-1/2 -bottom-4 w-0 h-0"
//                   style={{ borderLeft: "12px solid transparent", borderRight: "12px solid transparent", borderTop: "16px solid #ffb02e", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))" }} />
//               </div>
//             </div>
//           </div>
//           {/* reound & ping */}
//           <div className="absolute left-1/2 -translate-x-1/2 top-[360px] w-[332px] z-10 flex justify-between items-center">
//             {/* Round Info */}
//             <div className="text-white font-semibold text-sm tracking-wide">
//               Round: <span className="text-amber-300">{roundCounter}</span>
//             </div>

//             {/* Connection Info */}
//             <div className="flex items-center justify-center gap-1 p-1 bg-amber-300/50 rounded-full shadow-lg text-green-500">
//               <Wifi className="" size={16} />
//               <span className="text-xs font-medium">460ms</span>
//             </div>
//           </div>

//           {/* RESULT STRIP */}
//           <div className="absolute left-1/2 -translate-x-1/2 top-[390px] w-[332px] z-10">
//             <div className="px-3 py-2 rounded-2xl frost"
//               style={{ background: "rgba(180,220,110,.22)", border: "1px solid rgba(255,255,255,.6)", boxShadow: "0 8px 20px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.5)" }}>
//               <div className="flex items-center gap-2 text-sm">
//                 <span className="text-white/90 drop-shadow">Result:</span>
//                 <div className="flex gap-2 overflow-hidden">
//                   {history.length ? history.map((f, idx) => (
//                     <div key={idx} className="px-2 h-6 rounded-full grid place-items-center"
//                       style={{ background: "linear-gradient(180deg,#fff,#f0f5ff)", border: "1px solid #ffffff" }}>
//                       <span>{EMOJI[f]}</span>
//                     </div>
//                   )) : <span className="text-black/50 text-xs">—</span>}
//                 </div>
//               </div>
//             </div>
//           </div>

//           {/* BET CARDS */}
//           <BetsPanel
//             FRUITS={FRUITS}
//             COLORS={COLORS}
//             EMOJI={EMOJI}
//             MULT={MULT}
//             bets={bets}
//             fmt={fmt}
//             onPlace={onPlace}
//             betCardRef={betCardRef}
//             selectedChip={selectedChip}
//           />

//           {/* BOTTOM BAR */}
//           <BottomBar
//             balance={balance}
//             balanceRef={balanceRef}
//             CHIPS={CHIPS}
//             CHIP_COLORS={CHIP_COLORS}
//             selectedChip={selectedChip}
//             setSelectedChip={setSelectedChip}
//             chipRefs={chipRefs}
//             fmt={fmt}
//           />

//           {/* COIN FX */}
//           <FxLayer flies={flies} payoutFlies={payoutFlies} />

//           {/* TOAST */}
//           <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-16">
//             <AnimatePresence>
//               {toast && (
//                 <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }}
//                   className="px-3 py-1 rounded-full text-white text-[12px] font-semibold"
//                   style={{ background: "linear-gradient(180deg,#1d4ed8,#2563eb)", boxShadow: "0 10px 20px rgba(0,0,0,.25)" }}>
//                   {toast}
//                 </motion.div>
//               )}
//             </AnimatePresence>
//           </div>
//         </div>
//         {/* Ranking Dialog */}
//         <LeaderboardModal
//           open={showLeaderboard}
//           onClose={() => {
//             setShowLeaderboard(false);
//             setIntermissionSec(null);
//           }}
//           onStartNow={() => setIntermissionSec(0)}
//           intermissionSec={intermissionSec}
//           ranking={ranking}
//           user="user123"
//         />
//         <GameRules open={showGameRules} onClose={() => setShowGameRules(false)} />
//         <Record records={records} open={showRecord} onClose={() => setShowRecord(false)} />

//         {/* Show History Modal */}
//         <History history={history} open={showHistoryModal} onClose={() => setShowHistoryModal(false)} />

//         {/* Round Winner Dialog */}
//         <RoundWinnersModal
//           open={showRoundWinners}
//           onClose={() => setShowRoundWinners(false)}
//           entries={roundWinners}
//           meId={"user" + new Date().toDateString()} // Pass actual user ID here
//         />

//         {/* Settings bottom sheet */}
//         <SettingsDialog
//           open={settingsOpen}
//           onClose={() => setSettingsOpen(false)}
//           prefs={prefs}
//           setPrefs={setPrefs}
//         />
//       </div>
//     </div>
//   );
// }

// /* ==== Small presentational sub-fns (inline for single-file; not separate components) ==== */
// function BetsPanel({ FRUITS, COLORS, EMOJI, MULT, bets, fmt, onPlace, betCardRef, selectedChip }: any) {
//   return (
//     <div className="absolute left-1/2 -translate-x-1/2 top-[460px] w-[340px]">
//       <div className="rounded-3xl p-5 frost"
//         style={{ background: "rgba(140,220,255,.25)", border: "1px solid rgba(255,255,255,.7)", boxShadow: "0 10px 30px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.6)" }}>
//         <div className="grid grid-cols-3 gap-3">
//           {FRUITS.map((k: FruitKey, idx: number) => {
//             const cardGrad = [
//               "linear-gradient(180deg,#ffe6a3,#ffc86a)",
//               "linear-gradient(180deg,#b9f1c7,#61d38b)",
//               "linear-gradient(180deg,#ffb2a6,#ff6a57)",
//             ][idx];
//             return (
//               <div key={k} ref={betCardRef[k]} className="relative rounded-2xl border text-center pt-5 pb-3"
//                 style={{ background: cardGrad, borderColor: "rgba(255,215,128,.9)", boxShadow: "0 10px 18px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.8)" }}>
//                 <div className="absolute inset-0 flex items-center justify-center pointer-events-none"
//                   style={{ fontSize: "4rem", opacity: 0.12, color: COLORS[k], filter: "blur(2px)", transform: "translateY(8px)" }}>
//                   {EMOJI[k]}
//                 </div>
//                 <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full grid place-items-center z-20"
//                   style={{ background: "#ffffff", border: "2px solid rgba(255,215,128,.9)", boxShadow: "0 6px 12px rgba(0,0,0,.25)" }}>
//                   <span className="text-lg">{EMOJI[k]}</span>
//                 </div>
//                 <div className="relative">
//                   <div className="text-base font-extrabold" style={{ color: COLORS[k] }}>{fmt(bets[k])}</div>
//                   <div className="mt-1 text-2xl font-black text-amber-900">X{MULT[k]}</div>
//                   <div className="text-xs text-black/70">You: {fmt(bets[k])}</div>
//                 </div>
//                 <button onClick={() => onPlace(k)} className="absolute inset-0 rounded-2xl" title={`Bet ${selectedChip} on ${k}`} />
//               </div>
//             );
//           })}
//         </div>
//       </div>
//     </div>
//   );
// }

// function BottomBar({ balance, balanceRef, CHIPS, CHIP_COLORS, selectedChip, setSelectedChip, chipRefs, fmt }: any) {
//   return (
//     <div className="absolute left-1/2 -translate-x-1/2 bottom-3 w-[340px]">
//       <div className="flex items-center gap-3">
//         {/* Player Balance */}
//         <div
//           ref={balanceRef}
//           className="flex items-center gap-2 px-2 py-1 rounded-xl text-sm frost"
//           style={{
//             background: "rgba(255,255,255,.7)",
//             border: "1px solid #fff",
//             boxShadow: "0 6px 16px rgba(0,0,0,.15)",
//           }}
//         >
//          <div className="w-7 h-7 rounded-full grid place-items-center bg-white border">👤</div>
//           <div>
//             <div className="font-semibold text-purple-800">Samuel</div>
//             <div className="text-pink-700 flex">💰 {fmt(balance)}</div>
//           </div>
//         </div>

//         {/* Chips */}
//         <div className="flex-1 flex justify-center gap-3">
//           {CHIPS.map((v: number) => {
//             const c = CHIP_COLORS[v];
//             const selected = selectedChip === v;
//             const afford = balance >= v;

//             return (
//               <motion.button
//                 key={v}
//                 ref={(el: HTMLButtonElement | null) => { chipRefs.current[v] = el; }}
//                 whileTap={{ scale: 0.95, rotate: -2 }}
//                 whileHover={{ y: -3 }}
//                 onClick={() => afford && setSelectedChip(v)}
//                 className="relative rounded-full grid place-items-center transition-all duration-200 focus:outline-none"
//                 style={{
//                   width: 48,
//                   height: 48,
//                   transformStyle: "preserve-3d",
//                   boxShadow: selected
//                     ? `0 0 0 3px rgba(255,255,255,.18), 0 10px 20px ${c.base}55`
//                     : "0 8px 16px rgba(0,0,0,.35)",
//                   border: `2px solid ${selected ? c.base : "rgba(255,255,255,.14)"}`,
//                   background: afford
//                     ? `conic-gradient(
//                         #fff 0 15deg, ${c.base} 15deg 45deg,
//                         #fff 45deg 60deg, ${c.base} 60deg 90deg,
//                         #fff 90deg 105deg, ${c.base} 105deg 135deg,
//                         #fff 135deg 150deg, ${c.base} 150deg 180deg,
//                         #fff 180deg 195deg, ${c.base} 195deg 225deg,
//                         #fff 225deg 240deg, ${c.base} 240deg 270deg,
//                         #fff 270deg 285deg, ${c.base} 285deg 315deg,
//                         #fff 315deg 330deg, ${c.base} 330deg 360deg
//                       )`
//                     : "#ddd",
//                   cursor: afford ? "pointer" : "not-allowed",
//                 }}
//                 title={`${v}`}
//               >
//                 <div
//                   className="absolute rounded-full grid place-items-center text-[10px] font-extrabold tabular-nums"
//                   style={{
//                     width: 34,
//                     height: 34,
//                     background: selected
//                       ? "radial-gradient(circle at 50% 40%, #ffffff, #f0f9ff 65%, #dbeafe)"
//                       : "radial-gradient(circle at 50% 40%, #ffffff, #f3f4f6 65%, #e5e7eb)",
//                     border: "2px solid rgba(0,0,0,.15)",
//                     color: selected ? "#0b3a8e" : "#1f2937",
//                     boxShadow: "inset 0 2px 0 rgba(255,255,255,.45)",
//                   }}
//                 >
//                   {v >= 1000 ? v / 1000 + "K" : v}
//                 </div>

//                 {selected && (
//                   <div
//                     className="absolute inset-[-4px] rounded-full pointer-events-none"
//                     style={{
//                       border: `2px solid ${c.base}88`,
//                       boxShadow: `0 0 0 4px ${c.base}33, 0 0 20px ${c.base}66`,
//                     }}
//                   />
//                 )}
//               </motion.button>
//             );
//           })}
//         </div>
//       </div>
//     </div>
//   );
// }

// function FxLayer({ flies, payoutFlies }: any) {
//   return (
//     <>
//       <div className="pointer-events-none absolute inset-0 z-50">
//         <AnimatePresence>
//           {flies.map((f: any) => (
//             <motion.div key={f.id}
//               initial={{ x: f.from.x, y: f.from.y, opacity: 0, scale: 0.9 }}
//               animate={{ x: f.to.x, y: f.to.y, opacity: 1, scale: 1, rotate: 360 }}
//               exit={{ opacity: 1, scale: 1 }}
//               transition={{ type: "spring", stiffness: 240, damping: 20 }}
//               className="absolute">
//               <Coin />
//             </motion.div>
//           ))}
//         </AnimatePresence>
//       </div>
//       <div className="pointer-events-none absolute inset-0 z-50">
//         <AnimatePresence>
//           {payoutFlies.map((f: any) => (
//             <motion.div key={f.id}
//               initial={{ x: f.from.x, y: f.from.y, opacity: 0, scale: 0.9 }}
//               animate={{ x: f.to.x, y: f.to.y, opacity: 1, scale: 1, rotate: 360 }}
//               exit={{ opacity: 0, scale: 0.7 }}
//               transition={{ type: "spring", stiffness: 240, damping: 20 }}
//               className="absolute">
//               <Coin />
//             </motion.div>
//           ))}
//         </AnimatePresence>
//       </div>
//     </>
//   );
// }

// /* ========= Tiny Coin ========= */
// function Coin() {
//   return (
//     <div className="w-5 h-5 rounded-full border shadow-md flex items-center justify-center"
//       style={{ background: "radial-gradient(circle at 40% 30%, #fde68a, #fbbf24 55%, #f59e0b)", borderColor: "#fbbf24" }}>
//       <div className="w-5 h-5 rounded-full flex items-center justify-center"
//         style={{ background: "radial-gradient(circle at 40% 30%, #fff3c4, #fcd34d 60%, #fbbf24)", border: "1px solid #facc15" }}>
//         <span className="text-amber-900 text-[5px] font-extrabold">$</span>
//       </div>
//     </div>
//   );
// }
