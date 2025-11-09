import React from "react";
import { motion } from "framer-motion";

/** ======= CONFIG (visual only) ======= */
const SIZE = 260;                  // overall wheel size
const DISC_INSET = 15;             // inner disc margin
const SLICE_COUNT = 6;
const SLICE_ANGLE = 360 / SLICE_COUNT;
// rotate slices so one divider is straight up; adjust if you need
const SLICE_START_OFFSET = 0;      // deg
const POINTER_DEG = 270;           // bottom

type FruitKey = "lemon" | "watermelon" | "apple";
const WHEEL_SLICES: FruitKey[] = ["watermelon", "apple", "lemon", "apple", "lemon", "watermelon"];

const EMOJI: Record<FruitKey, string> = {
  lemon: "🥭" /* mango-like look in your image, use 🍋 if you prefer */,
  watermelon: "🍉",
  apple: "🍎",
};

const COLORS: Record<FruitKey, string> = {
  lemon: "#fbbf24",
  watermelon: "#ef4444",
  apple: "#f87171",
};

export default function FruitWheelDesign() {
  // visual demo keeps wheel static; wire up rotation logic later if you want
  const wheelControls = { rotate: 0 };

  return (
    <div className="absolute left-1/2 -translate-x-1/2 top-[120px]">
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        {/* ===== RIM (gold, glossy) ===== */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 30% 25%, #ffe487 0 35%, #ffc64a 55%, #e98a13 75%, #b45a00 100%)",
            boxShadow:
              "0 14px 42px rgba(0,0,0,.35), inset 0 0 0 2px rgba(255,255,255,.35), inset 0 12px 20px rgba(255,255,255,.18)",
            filter: "saturate(1.05)",
          }}
        />

        {/* ===== studs around rim ===== */}
        {Array.from({ length: 18 }).map((_, i) => {
          const a = (i / 18) * 360;
          return (
            <div
              key={i}
              className="absolute w-2 h-2 rounded-full"
              style={{
                left: "50%",
                top: "50%",
                transform: `translate(-50%,-50%) rotate(${a}deg) translate(${SIZE / 2 - 12}px,0)`,
                background:
                  "radial-gradient(circle at 30% 30%, #fff7cc 0 40%, #e39b17 60%, #6d3d00 100%)",
                boxShadow: "0 1px 2px rgba(0,0,0,.4)",
              }}
            />
          );
        })}

        {/* ===== DISC (spins) ===== */}
        <motion.div
          className="absolute rounded-full overflow-hidden"
          animate={wheelControls}
          style={{
            inset: DISC_INSET,
            background:
              "radial-gradient(circle at 50% 35%, #6ec5ff 0 40%, #3ba2f0 55%, #2c7bd5 70%, #2460b4 100%)",
            boxShadow:
              "inset 0 8px 20px rgba(255,255,255,.25), inset 0 -10px 18px rgba(0,0,0,.25)",
          }}
        >
          {/* slice dividers (white spokes) */}
          {Array.from({ length: SLICE_COUNT }).map((_, i) => (
            <div
              key={i}
              className="absolute left-1/2 top-1/2"
              style={{
                width: 2,
                height: "52%",
                background:
                  "linear-gradient(to bottom, rgba(255,255,255,.9), rgba(255,255,255,.55))",
                transform: `translate(-50%,-100%) rotate(${i * SLICE_ANGLE + SLICE_START_OFFSET}deg)`,
                transformOrigin: "50% 100%",
                filter: "drop-shadow(0 1px 0 rgba(0,0,0,.15))",
              }}
            />
          ))}

          {/* subtle inner rim highlight */}
          <div
            className="absolute inset-0 rounded-full"
            style={{
              boxShadow:
                "inset 0 0 0 6px rgba(255,255,255,.2), inset 0 0 0 12px rgba(255,255,255,.08)",
            }}
          />

          {/* colored arcs + fruit emojis */}
          {WHEEL_SLICES.map((k, i) => {
            const centerA = i * SLICE_ANGLE + SLICE_START_OFFSET + SLICE_ANGLE / 2;
            return (
              <div key={i} className="absolute inset-0">
                {/* soft arc tint per slice */}
                <div
                  className="absolute inset-0"
                  style={{
                    background: `conic-gradient(from ${-SLICE_ANGLE / 2}deg, ${COLORS[k]}55 0 ${SLICE_ANGLE}deg, transparent ${SLICE_ANGLE}deg)`,
                    maskImage:
                      "radial-gradient(circle at 50% 50%, black 0 70%, transparent 71%)",
                    WebkitMaskImage:
                      "radial-gradient(circle at 50% 50%, black 0 70%, transparent 71%)",
                    transform: `rotate(${i * SLICE_ANGLE + SLICE_START_OFFSET}deg)`,
                  }}
                />
                {/* fruit near rim, centered in slice */}
                <div
                  className="absolute text-3xl"
                  style={{
                    left: "50%",
                    top: "50%",
                    transform: `translate(-50%,-50%) rotate(${centerA}deg) translate(${SIZE * 0.315}px) rotate(${-centerA}deg)`,
                    filter: "drop-shadow(0 2px 2px rgba(0,0,0,.35))",
                  }}
                  aria-label={k}
                  title={k}
                >
                  {EMOJI[k]}
                </div>
              </div>
            );
          })}

          {/* center gold ball */}
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center font-bold"
            style={{
              width: 60,
              height: 60,
              background:
                "radial-gradient(circle at 35% 30%, #fff7d1 0 32%, #ffd86a 50%, #eaa427 68%, #b96c0c 100%)",
              boxShadow:
                "0 10px 24px rgba(0,0,0,.35), inset 0 2px 10px rgba(255,255,255,.45), inset 0 -10px 16px rgba(0,0,0,.25)",
              color: "#3b2a00",
              fontSize: 28,
            }}
          >
            9
            <div
              className="absolute rounded-full pointer-events-none"
              style={{
                width: "70%",
                height: "70%",
                top: "6%",
                left: "7%",
                background:
                  "radial-gradient(circle at 30% 20%, rgba(255,255,255,.9) 0 35%, rgba(255,255,255,.3) 60%, transparent 70%)",
                filter: "blur(1px)",
              }}
            />
          </div>
        </motion.div>

        {/* ===== Fixed pointer at bottom ===== */}
        <div
          className="absolute left-1/2 -translate-x-1/2"
          style={{
            bottom: -12,
            transform: `translateX(-50%) rotate(${POINTER_DEG}deg)`,
          }}
        >
          {/* triangle tip */}
          <div
            className="w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[22px]"
            style={{
              borderTopColor: "#f7e27d",
              filter: "drop-shadow(0 4px 8px rgba(0,0,0,.45))",
            }}
          />
          {/* small base cap */}
          <div
            className="mx-auto mt-[2px] rounded-b-md -rotate-90"
            style={{
              width: 22,
              height: 6,
              background: "linear-gradient(#ffe487, #eaa427)",
              boxShadow:
                "0 2px 6px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.5)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
