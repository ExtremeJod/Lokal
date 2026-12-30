import { useState } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import type { PanInfo } from 'framer-motion';
import { ArrowRight, Check, Heart, X } from 'lucide-react';
import { SWIPE_TUTORIAL_ID } from './SwipeTutorial';

interface TutorialCardData {
  id: string;
  emoji: string;
  name: string;
  hint: string;
}

const TUTORIAL_CARDS: TutorialCardData[] = [
  {
    id: 'tut-heritage',
    emoji: '🏛️',
    name: 'Heritage Palace',
    hint: 'Drag RIGHT to save a place you love',
  },
  {
    id: 'tut-mountain',
    emoji: '🏔️',
    name: 'Mountain Trail',
    hint: 'Drag LEFT to skip what doesn\'t fit',
  },
  {
    id: 'tut-beach',
    emoji: '🏖️',
    name: 'Sunny Beach',
    hint: 'Save a few, then turn them into a trip',
  },
];

const SWIPE_THRESHOLD = 70;

interface TutorialCardProps {
  card: TutorialCardData;
  index: number;
  total: number;
  onCommit: () => void;
}

function TutorialCard({ card, index, total, onCommit }: TutorialCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-12, 12]);
  const likeOpacity = useTransform(x, [20, 90], [0, 1]);
  const skipOpacity = useTransform(x, [-90, -20], [1, 0]);

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.x > SWIPE_THRESHOLD || info.velocity.x > 450) {
      onCommit();
    } else if (info.offset.x < -SWIPE_THRESHOLD || info.velocity.x < -450) {
      onCommit();
    }
  };

  return (
    <motion.div
      drag="x"
      style={{ x, rotate }}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragEnd={handleDragEnd}
      whileDrag={{ cursor: 'grabbing', scale: 1.015 }}
      initial={{ scale: 0.94, opacity: 0, y: 14 }}
      animate={{
        scale: 1,
        opacity: 1,
        y: 0,
        transition: { type: 'spring', stiffness: 320, damping: 28, mass: 0.85 },
      }}
      className="relative w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-[28px] border border-border/80 bg-white shadow-swipe"
    >
      {/* Visual feedback stamps (same as real swipe screen) */}
      <motion.div
        style={{ opacity: likeOpacity }}
        className="pointer-events-none absolute top-4 left-4 z-20 rounded-full border-2 border-sage bg-white/95 px-3.5 py-1 text-xs font-bold text-sage shadow-sm"
      >
        Saved
      </motion.div>
      <motion.div
        style={{ opacity: skipOpacity }}
        className="pointer-events-none absolute top-4 right-4 z-20 rounded-full border-2 border-terracotta bg-white/95 px-3.5 py-1 text-xs font-bold text-terracotta shadow-sm"
      >
        Skip
      </motion.div>

      <div className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-teal-soft via-surface to-sand/60">
        <span className="text-6xl drop-shadow-sm" aria-hidden="true">
          {card.emoji}
        </span>
      </div>

      <div className="space-y-1.5 p-5">
        <p className="text-[11px] font-semibold tracking-wide text-teal uppercase">
          Practice card {index + 1} of {total}
        </p>
        <h3 className="font-serif text-xl leading-tight font-medium text-ink">
          {card.name}
        </h3>
        <p className="text-sm text-ink-muted">{card.hint}</p>
      </div>
    </motion.div>
  );
}

export function InteractiveSwipeTutorial({
  onDismiss,
}: {
  onDismiss: (tutorialId: string) => void;
}) {
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [finished, setFinished] = useState(false);

  const currentCard = TUTORIAL_CARDS[currentCardIndex];

  const handleCardCommit = () => {
    if (currentCardIndex < TUTORIAL_CARDS.length - 1) {
      setCurrentCardIndex((prev) => prev + 1);
    } else {
      setFinished(true);
    }
  };

  const handleFinish = () => {
    onDismiss(SWIPE_TUTORIAL_ID);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Interactive swipe tutorial"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/85 p-4 backdrop-blur-sm"
    >
      {finished ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          className="w-full max-w-sm rounded-[28px] border border-border/80 bg-white p-7 text-center shadow-floating"
        >
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage-soft text-sage">
            <Check className="h-7 w-7" strokeWidth={2.4} />
          </span>
          <h2 className="mt-4 font-serif text-2xl font-medium text-ink">
            You’re ready!
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Swipe right to save, left to skip. Your shortlist becomes your
            day-by-day itinerary.
          </p>
          <button
            type="button"
            onClick={handleFinish}
            autoFocus
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-teal px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/50"
          >
            Got it, let’s explore
            <ArrowRight className="h-4 w-4" />
          </button>
        </motion.div>
      ) : (
        <div className="w-full max-w-sm">
          <div className="mb-4 flex items-center justify-between px-1">
            <p className="text-xs font-semibold text-white/90">
              Learn the swipe gesture
            </p>
            <button
              type="button"
              onClick={handleFinish}
              className="text-xs font-medium text-white/70 underline-offset-2 transition hover:text-white hover:underline focus-visible:outline-none"
            >
              Skip tutorial
            </button>
          </div>

          <div className="relative min-h-[330px]">
            {/* Stacked card behind for depth */}
            <div
              aria-hidden="true"
              className="absolute inset-x-3 top-2 h-[300px] rounded-[28px] border border-white/15 bg-white/25"
            />
            {currentCard && (
              <TutorialCard
                key={currentCard.id}
                card={currentCard}
                index={currentCardIndex}
                total={TUTORIAL_CARDS.length}
                onCommit={handleCardCommit}
              />
            )}
          </div>

          {/* Progress dots */}
          <div className="mt-5 flex items-center justify-center gap-2">
            {TUTORIAL_CARDS.map((card, i) => (
              <span
                key={card.id}
                className={`h-1.5 rounded-full transition-all ${
                  i === currentCardIndex
                    ? 'w-6 bg-white'
                    : i < currentCardIndex
                      ? 'w-1.5 bg-sage'
                      : 'w-1.5 bg-white/40'
                }`}
              />
            ))}
          </div>

          <div className="mt-4 flex items-center justify-center gap-6 text-white/85">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              <X className="h-4 w-4 text-terracotta" strokeWidth={2.4} />
              Left = Skip
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              <Heart className="h-4 w-4 text-sage" strokeWidth={2.4} />
              Right = Save
            </span>
          </div>
        </div>
      )}
    </motion.div>
  );
}