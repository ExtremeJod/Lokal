import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Compass, Hand, Heart, X } from 'lucide-react';

export const SWIPE_TUTORIAL_ID = 'swipe-discovery-tutorial';

interface SwipeTutorialProps {
  onDismiss: () => void;
  /** Show a visible close affordance to re-open the tutorial later */
  onDismissedPermanently?: () => void;
}

/**
 * First-time tutorial overlay for the attraction discovery (swipe) experience.
 * - Explains LEFT = skip and RIGHT = select with an animated demonstration.
 * - Mentions on-screen buttons as an alternative to swiping.
 * - Blocks swiping underneath via a fixed full-screen overlay with pointer events.
 */
export function SwipeTutorial({ onDismiss }: SwipeTutorialProps) {
  const [demoDirection, setDemoDirection] = useState<'left' | 'right'>('right');

  // Loop the card animation between left and right demonstrations
  useEffect(() => {
    const timer = window.setInterval(() => {
      setDemoDirection((prev) => (prev === 'right' ? 'left' : 'right'));
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="swipe-tutorial-title"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-ink/60 p-4 backdrop-blur-sm sm:items-center"
    >
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[28px] border border-border/70 bg-white shadow-floating"
      >
        {/* Header */}
        <div className="relative overflow-hidden rounded-t-[28px] bg-gradient-to-br from-teal to-teal-hover px-6 pt-7 pb-8 text-center text-white">
          <Compass className="mx-auto h-10 w-10 opacity-90" strokeWidth={1.6} />
          <h2
            id="swipe-tutorial-title"
            className="mt-2 font-serif text-2xl font-medium tracking-tight sm:text-3xl"
          >
            Welcome to Your Place Discovery!
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-white/90">
            Discover attractions and decide which places you want to include in your itinerary.
          </p>
        </div>

        {/* Swipe demonstration */}
        <div className="border-b border-border/60 bg-surface/60 px-6 py-6">
          <div className="flex items-center justify-center">
            <motion.div
              key={demoDirection}
              initial={{ x: 0, rotate: 0, opacity: 0.85 }}
              animate={{
                x: demoDirection === 'right' ? 88 : -88,
                rotate: demoDirection === 'right' ? 14 : -14,
                opacity: 0,
              }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.35 }}
              className="relative flex h-24 w-32 items-center justify-center rounded-2xl border border-border bg-white shadow-card"
            >
              <Compass className="h-7 w-7 text-ink-soft" strokeWidth={1.6} />
            </motion.div>
          </div>
          <p className="mt-3 text-center text-[11px] font-medium text-ink-soft">
            {demoDirection === 'right'
              ? 'Swiping right — saving this place'
              : 'Swiping left — skipping this place'}
          </p>
        </div>

        {/* Gesture explanations */}
        <div className="space-y-4 px-6 py-6">
          {/* Skip: swipe LEFT */}
          <div className="flex items-start gap-3.5 rounded-2xl border border-terracotta/25 bg-terracotta-soft/50 p-4">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-terracotta text-white">
              <X className="h-5 w-5" strokeWidth={2.4} />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Swipe LEFT to skip a place
              </h3>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-muted">
                <li>• The place will NOT be added to your itinerary.</li>
                <li>• You can continue exploring other attractions.</li>
              </ul>
            </div>
          </div>

          {/* Save: swipe RIGHT */}
          <div className="flex items-start gap-3.5 rounded-2xl border border-sage/30 bg-sage-soft/60 p-4">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage text-white">
              <Heart className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Swipe RIGHT to select a place
              </h3>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-muted">
                <li>• The place will be added to your shortlisted attractions for this trip.</li>
                <li>• Selected places can be used when generating your itinerary.</li>
              </ul>
            </div>
          </div>

          {/* Buttons alternative */}
          <div className="flex items-start gap-3.5 rounded-2xl border border-border bg-surface/70 p-4">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-soft text-sky">
              <Hand className="h-5 w-5" strokeWidth={2} />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink">Prefer buttons?</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                You can also use the on-screen skip and save buttons below each card instead of swiping.
              </p>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="border-t border-border/60 px-6 py-5">
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-teal px-6 py-3.5 text-sm font-semibold text-white shadow-card transition hover:bg-teal-hover"
          >
            Got It, Let&rsquo;s Explore
          </button>
          <p className="mt-2.5 text-center text-[11px] text-ink-soft">
            You can revisit this guide anytime from the help icon.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
