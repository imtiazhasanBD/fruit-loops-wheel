import { AnimatePresence, motion } from "framer-motion";

const rules = [
  "Choose your bet amount and the food you bet on;",
  "Each betting round lasts 30 seconds and results are announced immediately;",
  "If the announced result matches the food you chose, you will receive a reward with the corresponding odds;",
  "As more users participate, the prize pool will increase. When the pool reaches a certain amount, there will be chances for pizza or salad rewards;",
  "If salad is announced, all vegetables will be rewarded;",
  "If pizza is announced, all meat will be rewarded;",
  "If the player chooses meat and the result is meat, they will be rewarded;",
];

const GameRules = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[999] grid place-items-center bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          {/* Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="relative w-[92%] max-w-md rounded-3xl text-white pointer-events-auto"
            style={{
              background:
                "linear-gradient(180deg,#bf3af3,#9222ce)",
              border: "4px solid rgba(255,215,128,.6)",
              boxShadow:
                "0 0 0 6px rgba(255,215,128,.2) inset, 0 16px 40px rgba(255,215,128,.3)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Ribbon */}
            <div className="absolute -top-8 left-1/2 -translate-x-1/2">
              <motion.div
                initial={{ y: -16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.05 }}
              >
                <RibbonBlueTwisted>GAME RULES</RibbonBlueTwisted>
              </motion.div>
            </div>

            {/* Close Button */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={onClose}
              className="absolute right-2.5 top-4 grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white/90 hover:bg-white/25"
              aria-label="Close"
            >
              ✕
            </motion.button>

            {/* Content */}
            <div className="px-4 pt-14 pb-6 text-sm">
              <ol className="list-decimal pl-5 space-y-3 text-white/85">
                {rules.map((rule, i) => (
                  <motion.li
                    key={i}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + i * 0.05 }}
                  >
                    {rule}
                  </motion.li>
                ))}
              </ol>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default GameRules;

/* ===== Reusable Ribbon (blue, twisted tails) ===== */
function RibbonBlueTwisted({ children }: { children: React.ReactNode }) {
  return (
 <div className="relative flex justify-center transition-all">
      {/* Left tail */}
      <div
        className="absolute -left-10 top-1/2 h-8 w-10 -translate-y-1/2 rotate-[-12deg] rounded-l-md"
        style={{
          background: "linear-gradient(180deg,#bf3af3,#9222ce)",
          boxShadow: "-4px 4px 0 rgba(255,215,128,.6)",
          transition: "transform 0.3s ease-out, box-shadow 0.3s ease-out",
        }}
      />
      {/* Right tail */}
      <div
        className="absolute -right-10 top-1/2 h-8 w-10 -translate-y-1/2 rotate-[12deg] rounded-r-md"
        style={{
          background: "linear-gradient(180deg,#bf3af3,#9222ce)",
          boxShadow: "4px 4px 0 rgba(255,215,128,.6)",
          transition: "transform 0.3s ease-out, box-shadow 0.3s ease-out",
        }}
      />
      {/* Body */}
      <div
        className="relative min-w-[200px] rounded-[16px] px-6 py-1.5 text-center text-[18px] font-extrabold tracking-wide text-white"
        style={{
          background: "linear-gradient(180deg,#bf3af3,#9222ce)",
          textShadow: "0 1px 0 rgba(0,0,0,.25)",
          boxShadow: "0 6px 12px rgba(255,215,128,.3), inset 0 2px 0 rgba(255,215,128,.4)",
          border: "2px solid rgba(255,215,128,.6)",
        }}
      >
        {children}
      </div>
    </div>
  );
}
