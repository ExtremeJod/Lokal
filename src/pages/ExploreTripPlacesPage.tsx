import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'framer-motion';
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
import { useApp } from '../context/AppContext';
import { formatDateRange, formatDurationMinutes } from '../utils/dates';

interface TripSwipeCardProps {
  attraction: Attraction;
  destinationId: string;
  onCommitSwipe: (action: 'like' | 'skip') => void;
  exitDirection: 'left' | 'right' | null;
}

function TripSwipeCard({
  attraction,
  destinationId,
  onCommitSwipe,
  exitDirection,
}: TripSwipeCardProps) {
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

export function ExploreTripPlacesPage() {
  const navigate = useNavigate();
  const {
    activeTrip,
    swipeActiveTripAttraction,
    undoActiveTripSwipe,
    resetActiveTripSkipped,
    generateActiveTripItinerary,
    showToast,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<AttractionCategory | 'All'>('All');
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);

  const destination = activeTrip.destinationId
    ? getDestinationById(activeTrip.destinationId)
    : undefined;

  const allDestinationCards = useMemo(() => {
    if (!destination) return [];
    return getAttractionsForDestination(destination.id, {
      maxCards: DEFAULT_CARD_LIMIT,
      seasonal: true,
    });
  }, [destination]);

  const deck = useMemo(() => {
    const seen = new Set([
      ...activeTrip.savedAttractionIds,
      ...activeTrip.skippedAttractionIds,
    ]);
    return allDestinationCards.filter((item) => {
      if (seen.has(item.id)) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [allDestinationCards, activeTrip.savedAttractionIds, activeTrip.skippedAttractionIds, categoryFilter]);

  if (!destination) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Choose your trip destination first</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Start by selecting where you’re travelling from and where you’re going.
        </p>
        <Link
          to="/plan-trip"
          className="mt-5 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to Plan Your Trip
        </Link>
      </div>
    );
  }

  const currentCard = deck[0];
  const nextCard = deck[1];

  const handleAction = async (action: 'like' | 'skip') => {
    if (!currentCard || isAnimating) return;
    setExitDirection(action === 'like' ? 'right' : 'left');
    setIsAnimating(true);
    await swipeActiveTripAttraction(currentCard.id, action);
    if (action === 'like') {
      showToast(`Added ${currentCard.name}`);
    }
    window.setTimeout(() => setIsAnimating(false), 120);
  };

  const handleUndo = async () => {
    if (activeTrip.swipeHistory.length === 0) return;
    const undone = await undoActiveTripSwipe();
    if (undone) {
      setExitDirection(null);
      showToast(undone.action === 'like' ? 'Removed last saved place' : 'Restored skipped place');
    }
  };

  const handleBuildItinerary = async () => {
    if (activeTrip.savedAttractionIds.length === 0) {
      showToast('Swipe right on at least one attraction first');
      return;
    }
    await generateActiveTripItinerary();
    navigate('/plan-trip/itinerary');
  };

  const reviewedCount =
    activeTrip.savedAttractionIds.length + activeTrip.skippedAttractionIds.length;
  const totalCount = allDestinationCards.length;
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((reviewedCount / totalCount) * 100)) : 0;

  return (
    <div className="mx-auto max-w-xl px-4 pt-4 sm:px-6 sm:pt-6">
      {/* Back to Current Trip Configuration + Selected Count */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/plan-trip"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Trip setup</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-sage/25 bg-sage-soft px-3.5 py-1.5 text-xs font-semibold text-sage tabular-nums">
          <BookmarkCheck className="h-3.5 w-3.5" />
          {activeTrip.savedAttractionIds.length} selected
        </span>
      </div>

      {/* Explicit Destination Heading & Active Trip Summary */}
      <div className="mt-3">
        <h1 className="font-serif text-2xl font-medium text-ink sm:text-3xl">
          Explore {destination.name}
        </h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          {activeTrip.startingLocation ? `From ${activeTrip.startingLocation} • ` : ''}
          {formatDateRange(activeTrip.arrivalDate, activeTrip.departureDate)} •{' '}
          {activeTrip.transportMode} • {activeTrip.pace} pace
        </p>
      </div>

      {/* Progress Bar */}
      <div className="mt-3">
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

      {/* Category Filter Chips */}
      <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategoryFilter('All')}
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
            categoryFilter === 'All'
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
            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
              categoryFilter === cat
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
              <TripSwipeCard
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
              You have selected {activeTrip.savedAttractionIds.length}{' '}
              {activeTrip.savedAttractionIds.length === 1 ? 'place' : 'places'} for your trip.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {activeTrip.savedAttractionIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBuildItinerary}
                  className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-hover"
                >
                  Build My Itinerary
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
              {activeTrip.skippedAttractionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => resetActiveTripSkipped()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface-warm"
                >
                  <RotateCcw className="h-4 w-4" />
                  Revisit skipped ({activeTrip.skippedAttractionIds.length})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Skip / Undo / Save */}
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
          disabled={activeTrip.swipeHistory.length === 0}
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
          className="inline-flex h-15 w-15 items-center justify-center rounded-full border border-sage/25 bg-sage text-white shadow-card transition hover:scale-105 hover:bg-[#31684f] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Heart className="h-7 w-7" strokeWidth={2.1} />
        </button>
      </div>

      {/* Primary Action: Build My Itinerary */}
      <div className="mt-5 flex flex-col items-center gap-2 text-center">
        <button
          type="button"
          onClick={handleBuildItinerary}
          disabled={activeTrip.savedAttractionIds.length === 0}
          className="inline-flex items-center gap-2 rounded-full bg-teal px-6 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-teal-hover disabled:cursor-not-allowed disabled:opacity-45"
        >
          Build My Itinerary ({activeTrip.savedAttractionIds.length} selected)
          <ArrowRight className="h-4 w-4" />
        </button>
        <p className="text-xs text-ink-soft">
          Drag right to include, drag left to skip, or use the buttons above.
        </p>
      </div>
    </div>
  );
}
