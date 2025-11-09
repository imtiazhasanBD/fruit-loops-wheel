import { AnimatePresence, motion } from "framer-motion";

export type RecordEntry = {
    time: string;   // Time of the round
    bet: number;    // The bet placed
    result: string; // The result (fruit emoji)
    win: number;    // Amount won or lost (positive or negative)
};

const initialRecords: RecordEntry[] = [
    { time: "1:15 PM", bet: 2000, result: "🍎", win: -2000 },
    { time: "2:00 PM", bet: 500, result: "🍋", win: +750 },
    { time: "3:45 PM", bet: 1500, result: "🍉", win: -1500 },
];

type FruitKey = "lemon" | "watermelon" | "apple";
const EMOJI: Record<FruitKey, string> = { lemon: "🍋", watermelon: "🍉", apple: "🍎" };

const fmt = (n: number) => n.toLocaleString();
interface RecordProps {
    open: boolean;
    history: RecordEntry[];
    onClose: () => void;
}

export default function History({ open, history, onClose }: RecordProps) {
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
                    {/* Dialog card */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 14 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97, y: 6 }}
                        transition={{ type: "spring", stiffness: 220, damping: 22 }}
                        className="relative w-[92%] max-w-md rounded-3xl text-white pointer-events-auto"
                        style={{
                            background:
                                "linear-gradient(180deg,#bf3af3,#9222ce)",
                            border: "4px solid rgba(255,215,128,.1)",
                            boxShadow:
                                "0 0 0 6px rgba(255,215,128,.2) inset, 0 16px 40px rgba(255,215,128,.3)",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Twisted Ribbon */}
                        <div className="absolute -top-8 left-1/2 -translate-x-1/2">
                            <motion.div
                                initial={{ y: -16, opacity: 0 }}
                                animate={{ y: 0, opacity: 1 }}
                                transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.05 }}
                            >
                                <RibbonBlueTwisted>RESULT HISTORY</RibbonBlueTwisted>
                            </motion.div>
                        </div>

                        {/* Close Button */}
                        <motion.button
                            whileTap={{ scale: 0.95 }}
                            type="button"
                            onClick={onClose}
                            className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white/90 hover:bg-white/25"
                            aria-label="Close"
                        >
                            ✕
                        </motion.button>

                        {/* Content */}
                        <div className="grid grid-cols-8 gap-2 overflow-y-auto max-h-80 px-4 pt-12 pb-6">
                            {history.slice(0,48).map((record, index) => (
                                <div key={index} className="flex justify-center items-center text-xl">
                                    {EMOJI[record]}
                                </div>
                            ))}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

/* ===== Twisted Ribbon (blue) ===== */

function RibbonBlueTwisted({ children }: { children: React.ReactNode }) {
    return (
        <div className="relative flex justify-center">
            {/* Left tail */}
            <div
                className="absolute -left-10 top-1/2 h-8 w-10 -translate-y-1/2 rotate-[-12deg] rounded-l-md"
                style={{
                    background: "linear-gradient(180deg,#bf3af3,#9222ce)",
                    boxShadow: "-4px 4px 0 rgba(255,215,128,.2)",
                }}
            />
            {/* Right tail */}
            <div
                className="absolute -right-10 top-1/2 h-8 w-10 -translate-y-1/2 rotate-[12deg] rounded-r-md"
                style={{
                    background: "linear-gradient(180deg,#bf3af3,#9222ce)",
                    boxShadow: "4px 4px 0 rgba(255,215,128,.3)",
                }}
            />
            {/* Body */}
            <div
                className="relative min-w-[200px] rounded-[16px] px-6 py-1.5 text-center text-[16px] font-extrabold tracking-wide text-white"
                style={{
                    background: "linear-gradient(180deg,#bf3af3,#9222ce)",
                    textShadow: "0 1px 0 rgba(255,215,128,.3)",
                    boxShadow: "0 6px 12px rgba(0,0,0,.3), inset 0 2px 0 rgba(255,215,128,.4)",
                    border: "2px solid rgba(255,215,128,.2)",
                }}
            >
                {children}
            </div>
        </div>
    );
}
