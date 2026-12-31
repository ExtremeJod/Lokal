import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  useMotionValue,
  useTransform,
} from 'framer-motion';
import type { PanInfo } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Clock,
  Heart,
  IndianRupee,
  MapPin,
  RotateCcw,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { getDestinationById } from '../data/destinations';
import { CATEGORY_LIST, getAttractionsForDestination } from '../data/attractions';
import {
  DEFAULT_CARD_LIMIT,
  type Attraction,
  type AttractionCategory,
} from '../types/travel';
import { DestinationImage } from '../components/DestinationImage';
import { CategoryBadge } from '../components/CategoryBadge';
import { AttractionPracticalDetails } from '../components/AttractionPracticalDetails';
import { InteractiveSwipeTutorial } from '../components/InteractiveSwipeTutorial';
import { SWIPE_TUTORIAL_ID } from '../components/SwipeTutorial';
import { useApp } from '../context/AppContext';
import { formatDurationMinutes } from '../utils/dates';

interface SwipeCardProps {
  attraction: Attraction;
  destinationId: string;
  onCommitSwipe: (action: 'like' | 'skip') => void;
  exitDirection: 'left' | 'right' | null;
}

function ActiveSwipeCard({
  attraction,
  destinationId,
  onCommitSwipe,
  exitDirection,
}: SwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 260], [-14, 14]);
  const likeOpacity = useTransform(x, [24, 110], [0, 1]);
  const skipOpacity = useTransform(x, [-110, -24], [1, 0]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 105 || info.velocity.x > 520) {
      onCommitSwipe('like');
    } else if (info.offset.x < -105 || info.velocity.x < -520) {
      onCommitSwipe('skip');
    }
  };

  return (
    <motion.div
      key={attraction.id}
      style={{ x, rotate }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.92}
      dragTransition={{ bounceStiffness: 380, bounceDamping: 26 }}
      onDragEnd={handleDragEnd}
      initial={{ scale: 0.955, opacity: 0.82, y: 12 }}
      animate={{
        scale: 1,
        opacity: 1,
        y: 0,
        transition: { type: 'spring', stiffness: 320, damping: 28, mass: 0.85 },
      }}
      exit={{
        x: exitDirection === 'right' ? 460 : exitDirection === 'left' ? -460 : 0,
        rotate: exitDirection === 'right' ? 18 : exitDirection === 'left' ? -18 : 0,
        opacity: 0,
        scale: 0.94,
        transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
      }}
      whileDrag={{ cursor: 'grabbing', scale: 1.015 }}
      className="relative z-10 w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-2xl border border-border/90 bg-white shadow-swipe will-change-transform"
    >
      {/* Visual Feedback Stamps */}
      <motion.div
        style={{ opacity: likeOpacity }}
        className="pointer-events-none absolute top-5 left-5 z-20 rounded-sm border-2 border-sage bg-white/96 px-4 py-1 text-xs font-bold tracking-[0.14em] text-sage uppercase shadow-sm"
      >
        Saved
      </motion.div>
      <motion.div
        style={{ opacity: skipOpacity }}
        className="pointer-events-none absolute top-5 right-5 z-20 rounded-sm border-2 border-terracotta bg-white/96 px-4 py-1 text-xs font-bold tracking-[0.14em] text-terracotta uppercase shadow-sm"
      >
        Skip
      </motion.div>

      <div className="p-2 pb-0">
        <div className="relative overflow-hidden rounded-xl">
          <DestinationImage
            src={attraction.image}
            alt={attraction.name}
            destinationId={destinationId}
            category={attraction.category}
            priority
            className="aspect-[4/3] max-h-[300px] w-full sm:max-h-[330px]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink/60 to-transparent" />
          <div className="absolute bottom-3 left-3.5 flex flex-wrap items-center gap-2">
            <CategoryBadge category={attraction.category} className="bg-white/94 backdrop-blur" />
            <span className="inline-flex items-center gap-1 rounded-full bg-white/94 px-2.5 py-0.5 text-xs font-medium text-ink backdrop-blur">
              <MapPin className="h-3 w-3 text-terracotta" />
              {attraction.area}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-3 p-5 sm:p-6">
        <div className="space-y-1.5">
          <h2 className="font-serif text-[1.7rem] leading-tight font-medium text-ink">
            {attraction.name}
          </h2>
          <p className="text-sm leading-relaxed text-ink-muted">{attraction.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 pt-3 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-teal" />
            Est. {formatDurationMinutes(attraction.estimatedDurationMinutes)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sun className="h-3.5 w-3.5 text-sky" />
            Best: {attraction.suggestedTime}
          </span>
          {attraction.entryFee && (
            <span className="inline-flex items-center gap-1">
              <IndianRupee className="h-3.5 w-3.5 text-sage" />
              {attraction.entryFee}
            </span>
          )}
        </div>

        {attraction.tip && (
          <p className="rounded-xl bg-surface px-3 py-2 text-xs leading-relaxed text-ink-muted">
            Tip: {attraction.tip}
          </p>
        )}

        <AttractionPracticalDetails attraction={attraction} />
      </div>
    </motion.div>
  );
}

export function SwipeDiscoveryPage() {
  const { destinationId } = useParams<{ destinationId: string }>();
  const navigate = useNavigate();
  const {
    setActiveDestination,
    getOrCreateSession,
    swipeAttraction,
    undoLastSwipe,
    resetSkippedQueue,
    showToast,
    tutorialDismissalState,
    dismissTutorial,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<AttractionCategory | 'All'>('All');
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);

  const destination = destinationId ? getDestinationById(destinationId) : undefined;

  useEffect(() => {
    if (destination) setActiveDestination(destination.id);
  }, [destination, setActiveDestination]);

  const allDestinationCards = useMemo(() => {
    if (!destination) return [];
    return getAttractionsForDestination(destination.id, {
      maxCards: DEFAULT_CARD_LIMIT,
      seasonal: true,
    });
  }, [destination]);

  const session = destination ? getOrCreateSession(destination.id) : null;

  const deck = useMemo(() => {
    if (!session) return [];
    const seen = new Set([...session.savedAttractionIds, ...session.skippedAttractionIds]);
    return allDestinationCards.filter((item) => {
      if (seen.has(item.id)) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [allDestinationCards, session, categoryFilter]);

  const currentCard = deck[0];
  const nextCard = deck[1];

  const handleAction = async (action: 'like' | 'skip') => {
    if (!destination || !currentCard || isAnimating) return;
    setExitDirection(action === 'like' ? 'right' : 'left');
    setIsAnimating(true);
    await swipeAttraction(destination.id, currentCard.id, action);
    if (action === 'like') {
      showToast(`Saved ${currentCard.name}`);
    }
    window.setTimeout(() => setIsAnimating(false), 120);
  };

  const handleUndo = async () => {
    if (!destination || !session || session.swipeHistory.length === 0) return;
    const undone = await undoLastSwipe(destination.id);
    if (undone) {
      setExitDirection(null);
      showToast(undone.action === 'like' ? 'Removed last saved place' : 'Restored skipped place');
    }
  };

  if (!destination || !session) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Select a destination first</h1>
        <Link
          to="/"
          className="mt-5 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white"
        >
          Browse destinations
        </Link>
      </div>
    );
  }

  const reviewedCount =
    session.savedAttractionIds.length + session.skippedAttractionIds.length;
  const totalCount = allDestinationCards.length;
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((reviewedCount / totalCount) * 100)) : 0;

  return (
    <div className="mx-auto max-w-xl px-4 pt-4 sm:px-6 sm:pt-6">
      {!tutorialDismissalState.dismissedTutorials.includes(SWIPE_TUTORIAL_ID) && (
        <InteractiveSwipeTutorial onDismiss={dismissTutorial} />
      )}
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to={`/destination/${destination.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{destination.name}</span>
        </Link>

        <Link
          to="/my-places"
          className="inline-flex items-center gap-1.5 rounded-full border border-sage/25 bg-sage-soft px-3.5 py-1.5 text-xs font-semibold text-sage tabular-nums transition hover:bg-sage hover:text-white"
        >
          <BookmarkCheck className="h-3.5 w-3.5" />
          {session.savedAttractionIds.length} saved
        </Link>
      </div>

      {/* Progress Bar */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-xs text-ink-soft">
          <span className="tabular-nums">
            {reviewedCount} of {totalCount} explored (max {DEFAULT_CARD_LIMIT})
          </span>
          <span className="tabular-nums">{deck.length} left</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-sand/70">
          <div
            className="h-full rounded-full bg-teal transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Optional Category Filter Chips */}
      <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategoryFilter('All')}
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${categoryFilter === 'All'
            ? 'border-ink bg-ink text-white'
            : 'border-border bg-white text-ink-muted hover:text-ink'
            }`}
        >
          All
        </button>
        {CATEGORY_LIST.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${categoryFilter === cat
              ? 'border-teal bg-teal text-white'
              : 'border-border bg-white text-ink-muted hover:text-ink'
              }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Swipe Card Stage */}
      <div className="relative mt-5 min-h-[455px] sm:min-h-[490px]">
        {currentCard ? (
          <>
            {nextCard && (
              <motion.div
                key={`preview-${nextCard.id}`}
                aria-hidden="true"
                initial={{ scale: 0.92, y: 18, opacity: 0.5 }}
                animate={{ scale: 0.955, y: 12, opacity: 0.82 }}
                transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                className="pointer-events-none absolute inset-x-2 top-0 z-0 overflow-hidden rounded-[28px] border border-border/70 bg-white shadow-card will-change-transform"
              >
                <DestinationImage
                  src={nextCard.image}
                  alt=""
                  destinationId={destination.id}
                  category={nextCard.category}
                  className="aspect-[4/3] max-h-[290px] w-full sm:max-h-[320px]"
                />
                <div className="p-5">
                  <p className="font-serif text-xl text-ink/70">{nextCard.name}</p>
                </div>
              </motion.div>
            )}

            <AnimatePresence initial={false} custom={exitDirection}>
              <ActiveSwipeCard
                key={currentCard.id}
                attraction={currentCard}
                destinationId={destination.id}
                onCommitSwipe={handleAction}
                exitDirection={exitDirection}
              />
            </AnimatePresence>
          </>
        ) : (
          <div className="flex min-h-[380px] flex-col items-center justify-center rounded-[28px] border border-dashed border-sand-dark bg-white px-6 py-12 text-center shadow-card">
            <BookmarkCheck className="h-11 w-11 text-teal" />
            <h2 className="mt-4 font-serif text-2xl font-medium text-ink">
              {categoryFilter !== 'All'
                ? `No more ${categoryFilter.toLowerCase()} spots`
                : `You’ve explored ${destination.name}`}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
              You have {session.savedAttractionIds.length} shortlisted{' '}
              {session.savedAttractionIds.length === 1 ? 'place' : 'places'} ready to turn into a day-by-day itinerary.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {session.savedAttractionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate(`/destination/${destination.id}/plan`)}
                  className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-hover"
                >
                  Configure trip
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {categoryFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter('All')}
                  className="rounded-full border border-border bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface-warm"
                >
                  Show all categories
                </button>
              )}
              {session.skippedAttractionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => resetSkippedQueue(destination.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface-warm"
                >
                  <RotateCcw className="h-4 w-4" />
                  Revisit skipped ({session.skippedAttractionIds.length})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons: Skip / Undo / Save */}
      <div className="mt-5 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => handleAction('skip')}
          disabled={!currentCard || isAnimating}
          aria-label="Skip place"
          className="inline-flex h-15 w-15 items-center justify-center rounded-full border border-terracotta/25 bg-white text-terracotta shadow-card transition hover:scale-105 hover:bg-terracotta-soft disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="h-7 w-7" strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={handleUndo}
          disabled={session.swipeHistory.length === 0}
          aria-label="Undo last swipe"
          title="Undo previous swipe"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-border bg-white text-ink-muted shadow-card transition hover:scale-105 hover:bg-surface-warm hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Undo2 className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => handleAction('like')}
          disabled={!currentCard || isAnimating}
          aria-label="Save place"
          className="inline-flex h-15 w-15 items-center justify-center rounded-full border border-sage/25 bg-sage text-white shadow-card transition:hover:scale-105 hover:bg-[#31684f] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Heart className="h-7 w-7" strokeWidth={2.1} />
        </button>
      </div>

      {/* Helpful Gesture Hint + Continue CTA */}
      <div className="mt-4 flex flex-col items-center gap-3 text-center">
        <p className="text-xs text-ink-soft">
          Drag left to skip, drag right to save, or use the buttons above.
        </p>

        {session.savedAttractionIds.length > 0 && (
          <button
            type="button"
            onClick={() => navigate(`/destination/${destination.id}/plan`)}
            className="inline-flex items-center gap-2 rounded-full border border-teal/30 bg-teal-soft px-5 py-2 text-xs font-semibold text-teal transition hover:bg-teal hover:text-white"
          >
            Continue to trip setup ({session.savedAttractionIds.length} saved)
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}