import { Check } from 'lucide-react';
import { motion } from 'framer-motion';

export const SWIPE_TUTORIAL_ID = 'swipe_tutorial';

export function SwipeTutorial({ onDismiss }: { onDismiss: (tutorialId: string) => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 300 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-8 text-white"
    >
      <div className="bg-white/95 rounded-xl p-8 max-w-md text-center shadow-lg">
        <Check className="h-12 w-12 text-green-500 mx-auto mb-4" />
        <h2 className="text-2xl font-bold mb-2">Swipe Tutorial</h2>
        <p className="text-muted-max mb-6">Discover attractions and decide which places you want to include in your itinerary.</p>
        <button onClick={() => onDismiss(SWIPE_TUTORIAL_ID)} className="mt-4 rounded-full bg-primary px-4 py-2 text-white">
          Got It, Let's Explore
        </button>
      </div>
    </motion.div>
  );
}