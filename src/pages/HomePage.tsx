import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  MapPin,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { DESTINATIONS, REGIONS } from '../data/destinations';
import { getAttractionsForDestination } from '../data/attractions';
import { DestinationImage } from '../components/DestinationImage';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';
import { getSeasonForDate, getSeasonalDestinations } from '../services/seasonalDiscovery';

export function HomePage() {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [seasonalOpen, setSeasonalOpen] = useState(false);
  const seasonalSectionRef = useRef<HTMLElement | null>(null);

  const { setActiveDestination, getOrCreateSession } = useApp();
  const navigate = useNavigate();

  const seasonInfo = useMemo(() => getSeasonForDate(), []);
  const seasonalDestinations = useMemo(
    () => getSeasonalDestinations(DESTINATIONS),
    [],
  );

  const featuredDestinations = useMemo(
    () => DESTINATIONS.filter((d) => d.featured),
    [],
  );

  const searchSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return DESTINATIONS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.stateName.toLowerCase().includes(q),
    ).sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts || a.name.localeCompare(b.name);
    });
  }, [query]);

  const filteredDestinations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESTINATIONS.filter((d) => {
      const matchesRegion = selectedRegion === 'all' || d.stateId === selectedRegion;
      if (!matchesRegion) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.stateName.toLowerCase().includes(q)
      );
    });
  }, [query, selectedRegion]);

  const handleOpenDestination = (destinationId: string) => {
    setActiveDestination(destinationId);
    setSearchFocused(false);
    navigate(`/destination/${destinationId}`);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchSuggestions.length > 0) {
      e.preventDefault();
      handleOpenDestination(searchSuggestions[0].id);
    } else if (e.key === 'Escape') {
      setSearchFocused(false);
    }
  };

  const handleStartExploring = () => {
    setSeasonalOpen(true);
    window.setTimeout(() => {
      seasonalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const showSuggestions = searchFocused && query.trim().length > 0;

  return (
    <div>
      {/* Editorial Hero with Subtle Cartographic Paper Backdrop */}
      <section className="editorial-topo-bg border-b border-border/80">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14">
            <div className="space-y-7">
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <BrandLogo variant="full" />
                  <span className="h-4 w-px bg-border" aria-hidden="true" />
                  <span className="font-script text-xl text-terracotta">
                    Curated India Journeys
                  </span>
                </div>
                <h1 className="font-serif text-[2.65rem] leading-[1.05] font-medium tracking-[-0.015em] text-ink sm:text-5xl lg:text-[3.65rem]">
                  Plan trips that move at your pace across India.
                </h1>
                <p className="max-w-xl text-[0.95rem] leading-[1.75] text-ink-muted sm:text-base">
                  Explore curated cities and hill towns, shortlist places that speak to you, and
                  turn them into a realistic day-by-day plan saved right on your device.
                </p>
              </div>

              {/* Functional Destination Search Bar with Live Suggestions */}
              <div className="relative max-w-lg">
                <Search className="pointer-events-none absolute top-1/2 left-4 z-10 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft" />
                <input
                  type="text"
                  role="combobox"
                  aria-expanded={showSuggestions}
                  aria-autocomplete="list"
                  aria-label="Search destination"
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => {
                    window.setTimeout(() => setSearchFocused(false), 160);
                  }}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search Udaipur, Manali, Goa, Rajasthan..."
                  className="h-13 w-full rounded-xl border border-border bg-white pr-11 pl-11 text-sm text-ink shadow-card placeholder:text-ink-soft focus:border-teal focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery('');
                      setSearchFocused(false);
                    }}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-3 z-10 -translate-y-1/2 rounded-full p-1.5 text-ink-soft hover:bg-surface-warm hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}

                {/* Live Dropdown Suggestions */}
                {showSuggestions && (
                  <div
                    role="listbox"
                    aria-label="Destination suggestions"
                    className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-border bg-white shadow-floating"
                  >
                    {searchSuggestions.length === 0 ? (
                      <div className="px-4 py-5 text-center">
                        <p className="text-sm font-medium text-ink">
                          No destinations match &ldquo;{query.trim()}&rdquo;
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Try another city or state such as Udaipur, Manali, Jaipur, or Goa.
                        </p>
                      </div>
                    ) : (
                      <ul className="max-h-72 divide-y divide-border/60 overflow-y-auto">
                        {searchSuggestions.map((dest) => (
                          <li key={dest.id}>
                            <button
                              type="button"
                              role="option"
                              aria-selected={false}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => handleOpenDestination(dest.id)}
                              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-warm"
                            >
                              <DestinationImage
                                src={dest.coverImage}
                                alt={dest.name}
                                destinationId={dest.id}
                                className="h-11 w-14 shrink-0 rounded-lg"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-serif text-base font-medium text-ink">
                                  {dest.name}
                                </p>
                                <p className="truncate text-xs text-ink-soft">
                                  {dest.regionType === 'Union Territory'
                                    ? `${dest.stateName} (UT)`
                                    : dest.stateName}
                                </p>
                              </div>
                              <ArrowRight className="h-4 w-4 shrink-0 text-teal" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleStartExploring}
                  className="inline-flex items-center gap-2.5 rounded-lg bg-ink px-7 py-3.5 text-xs font-semibold tracking-[0.16em] text-white uppercase transition hover:bg-teal"
                >
                  Start exploring
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <Link
                  to="/saved-trips"
                  className="inline-flex items-center gap-2 rounded-lg border border-ink/20 bg-white px-6 py-3.5 text-xs font-semibold tracking-[0.14em] text-ink uppercase transition hover:border-teal hover:text-teal"
                >
                  View saved trips
                </Link>
              </div>
            </div>

            {/* Editorial White-Matted Postcard Collage */}
            <div className="grid grid-cols-12 items-start gap-3.5 sm:gap-4">
              <button
                type="button"
                onClick={() => handleOpenDestination('udaipur')}
                className="group col-span-7 overflow-hidden rounded-sm border border-border/90 bg-white p-2 pb-3.5 text-left shadow-postcard transition duration-300 hover:-translate-y-1 focus-visible:outline-none"
              >
                <DestinationImage
                  src="/images/udaipur.jpg"
                  alt="Udaipur palaces on Lake Pichola"
                  destinationId="udaipur"
                  priority
                  className="aspect-[4/5] w-full rounded-[2px]"
                  imgClassName="object-cover transition duration-700 group-hover:scale-[1.03]"
                />
                <div className="px-1.5 pt-3 text-center">
                  <p className="font-script text-xl leading-none text-terracotta">Udaipur</p>
                  <p className="mt-1 text-[10px] font-semibold tracking-[0.18em] text-ink-muted uppercase">
                    Rajasthan • Lake City
                  </p>
                </div>
              </button>

              <div className="col-span-5 flex flex-col gap-3.5 pt-3 sm:gap-4 sm:pt-5">
                <button
                  type="button"
                  onClick={() => handleOpenDestination('jaipur')}
                  className="group overflow-hidden rounded-sm border border-border/90 bg-white p-1.5 pb-2.5 text-left shadow-postcard transition duration-300 hover:-translate-y-1 focus-visible:outline-none"
                >
                  <DestinationImage
                    src="/images/jaipur.jpg"
                    alt="Jaipur Hawa Mahal"
                    destinationId="jaipur"
                    priority
                    className="aspect-[4/3] w-full rounded-[2px]"
                    imgClassName="object-cover transition duration-700 group-hover:scale-[1.03]"
                  />
                  <div className="px-1 pt-2 text-center">
                    <p className="font-script text-lg leading-none text-ink">Jaipur</p>
                    <p className="mt-0.5 text-[9px] font-semibold tracking-[0.16em] text-ink-soft uppercase">
                      Pink City
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenDestination('goa')}
                  className="group overflow-hidden rounded-sm border border-border/90 bg-white p-1.5 pb-2.5 text-left shadow-postcard transition duration-300 hover:-translate-y-1 focus-visible:outline-none"
                >
                  <DestinationImage
                    src="/images/goa.jpg"
                    alt="Goa palm shoreline"
                    destinationId="goa"
                    priority
                    className="aspect-[4/3] w-full rounded-[2px]"
                    imgClassName="object-cover transition duration-700 group-hover:scale-[1.03]"
                  />
                  <div className="px-1 pt-2 text-center">
                    <p className="font-script text-lg leading-none text-teal">Goa</p>
                    <p className="mt-0.5 text-[9px] font-semibold tracking-[0.16em] text-ink-soft uppercase">
                      Coastal Coves
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Seasonal & Popular Discovery Spotlight */}
        {!query && (
          <section
            ref={seasonalSectionRef}
            aria-labelledby="seasonal-heading"
            className={`mt-12 rounded-2xl border bg-white p-6 transition sm:mt-16 sm:p-9 ${
              seasonalOpen
                ? 'border-teal/35 shadow-card-hover'
                : 'border-border/90 shadow-card'
            }`}
          >
            <div className="flex flex-col gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-soft px-3 py-1 text-[11px] font-semibold tracking-[0.06em] text-teal uppercase">
                    <Sun className="h-3.5 w-3.5" />
                    {seasonInfo.monthName} • {seasonInfo.season}
                  </span>
                </div>
                <h2
                  id="seasonal-heading"
                  className="editorial-heading mt-3 text-xl text-ink sm:text-2xl"
                >
                  Journey <span className="text-terracotta">Begins</span>
                </h2>
                <p className="mt-1.5 max-w-2xl font-serif text-lg text-ink-muted">
                  Best destinations for {seasonInfo.season.toLowerCase()} travel —{' '}
                  {seasonInfo.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSeasonalOpen((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-ink/20 bg-surface px-4 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-ink uppercase transition hover:border-teal hover:bg-white hover:text-teal sm:self-auto"
              >
                <Sparkles className="h-3.5 w-3.5 text-teal" />
                {seasonalOpen ? 'Show top 4' : 'Explore all picks'}
              </button>
            </div>

            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {(seasonalOpen
                ? seasonalDestinations.slice(0, 8)
                : seasonalDestinations.slice(0, 4)
              ).map((dest) => {
                const topAttractions = getAttractionsForDestination(dest.id, {
                  seasonal: true,
                }).slice(0, 2);
                const isIdealNow = dest.suitableSeasons.includes(seasonInfo.season);
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => handleOpenDestination(dest.id)}
                    className="group flex flex-col overflow-hidden rounded-xl border border-border/80 bg-surface/50 text-left transition duration-300 hover:-translate-y-0.5 hover:border-teal/40 hover:bg-white hover:shadow-card-hover"
                  >
                    <div className="relative overflow-hidden">
                      <DestinationImage
                        src={dest.coverImage}
                        alt={dest.name}
                        destinationId={dest.id}
                        className="aspect-[4/3] w-full"
                        imgClassName="object-cover transition duration-700 group-hover:scale-[1.04]"
                      />
                      {isIdealNow && (
                        <span className="absolute top-2.5 left-2.5 rounded-sm bg-white/94 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.1em] text-sage uppercase shadow-sm backdrop-blur">
                          Ideal in {seasonInfo.season}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <p className="font-script text-lg leading-none text-terracotta">
                        {dest.stateName}
                      </p>
                      <h3 className="mt-1 font-serif text-xl font-medium text-ink">
                        {dest.name}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                        {topAttractions.map((a) => a.name).join(' • ')}
                      </p>
                      <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-[11px] font-semibold tracking-[0.12em] text-teal uppercase">
                        Explore places
                        <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Featured Destinations Editorial Strip */}
        {!query && selectedRegion === 'all' && (
          <section aria-labelledby="featured-heading" className="py-12 sm:py-16">
            <div className="mb-8 text-center">
              <p className="font-script text-2xl text-terracotta">Curated Highlights</p>
              <h2
                id="featured-heading"
                className="editorial-heading mt-1 text-2xl text-ink sm:text-[1.7rem]"
              >
                Featured <span className="text-terracotta">Destinations</span>
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-ink-muted">
                Signature starting points ready to discover, shortlist, and schedule day by day.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {featuredDestinations.slice(0, 4).map((dest) => {
                const attractionCount = getAttractionsForDestination(dest.id).length;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => handleOpenDestination(dest.id)}
                    className="group flex h-full flex-col overflow-hidden rounded-xl border border-border/90 bg-white p-2 pb-4 text-left shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-card-hover"
                  >
                    <div className="relative overflow-hidden rounded-lg">
                      <DestinationImage
                        src={dest.coverImage}
                        alt={dest.name}
                        destinationId={dest.id}
                        className="aspect-[4/5] w-full"
                        imgClassName="object-cover transition duration-700 group-hover:scale-[1.04]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col px-2.5 pt-4 text-center">
                      <p className="font-script text-xl leading-none text-terracotta">
                        {dest.regionType === 'Union Territory'
                          ? `${dest.stateName} (UT)`
                          : dest.stateName}
                      </p>
                      <h3 className="mt-1 font-serif text-2xl font-medium text-ink">
                        {dest.name}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                        {dest.tagline}
                      </p>
                      <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-3 mt-4 text-[11px] text-ink-soft">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {dest.recommendedDays}
                        </span>
                        <span className="font-semibold tracking-[0.06em] text-teal uppercase">
                          {attractionCount} spots
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Browse by State / UT + All Popular Destinations */}
        <section
          aria-labelledby="popular-heading"
          className="border-t border-border/80 py-12 sm:py-16"
        >
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="popular-heading"
                className="editorial-heading text-xl text-ink sm:text-2xl"
              >
                {query ? (
                  <>
                    Results for <span className="text-terracotta">&ldquo;{query.trim()}&rdquo;</span>
                  </>
                ) : (
                  <>
                    Destination <span className="text-terracotta">Directory</span>
                  </>
                )}
              </h2>
              <p className="mt-1.5 text-sm text-ink-muted">
                Browse by state or Union Territory — Chandigarh stays organized apart from
                neighboring states.
              </p>
            </div>
            <span className="text-xs font-semibold tracking-[0.12em] text-ink-soft uppercase tabular-nums">
              {filteredDestinations.length}{' '}
              {filteredDestinations.length === 1 ? 'destination' : 'destinations'}
            </span>
          </div>

          {/* Region Filter Chips */}
          <div className="no-scrollbar mb-8 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedRegion('all')}
              className={`shrink-0 rounded-lg border px-4 py-2 text-xs font-semibold tracking-[0.08em] uppercase transition ${
                selectedRegion === 'all'
                  ? 'border-ink bg-ink text-white'
                  : 'border-border bg-white text-ink-muted hover:border-ink/40 hover:text-ink'
              }`}
            >
              All India
            </button>
            {REGIONS.map((region) => (
              <button
                key={region.id}
                type="button"
                onClick={() => setSelectedRegion(region.id)}
                className={`shrink-0 rounded-lg border px-4 py-2 text-xs font-semibold tracking-[0.08em] uppercase transition ${
                  selectedRegion === region.id
                    ? 'border-teal bg-teal text-white'
                    : 'border-border bg-white text-ink-muted hover:border-ink/40 hover:text-ink'
                }`}
              >
                {region.type === 'Union Territory' ? `${region.name} (UT)` : region.name}
              </button>
            ))}
          </div>

          {filteredDestinations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sand-dark bg-white px-6 py-16 text-center">
              <Compass className="mx-auto h-9 w-9 text-ink-soft" />
              <h3 className="mt-3 font-serif text-2xl font-medium text-ink">
                No matching destinations
              </h3>
              <p className="mt-1 text-sm text-ink-muted">
                Try clearing your search or choosing another state or Union Territory.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedRegion('all');
                }}
                className="mt-5 rounded-lg bg-ink px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-white uppercase hover:bg-teal"
              >
                Show all destinations
              </button>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDestinations.map((dest) => {
                const savedCount = getOrCreateSession(dest.id).savedAttractionIds.length;
                const totalCards = getAttractionsForDestination(dest.id).length;

                return (
                  <article
                    key={dest.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-border/90 bg-white shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-card-hover"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenDestination(dest.id)}
                      className="relative block overflow-hidden text-left focus-visible:outline-none"
                    >
                      <DestinationImage
                        src={dest.coverImage}
                        alt={`${dest.name}, ${dest.stateName}`}
                        destinationId={dest.id}
                        className="aspect-[16/10] w-full"
                        imgClassName="object-cover transition duration-700 group-hover:scale-[1.04]"
                      />
                      {savedCount > 0 && (
                        <span className="absolute top-3 right-3 rounded-sm bg-sage px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] text-white uppercase shadow-sm">
                          {savedCount} saved
                        </span>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.12em] text-terracotta uppercase">
                            <MapPin className="h-3 w-3" />
                            {dest.regionType === 'Union Territory'
                              ? `${dest.stateName} (UT)`
                              : dest.stateName}
                          </p>
                          <h3 className="mt-1 font-serif text-2xl font-medium text-ink">
                            {dest.name}
                          </h3>
                        </div>
                        <span className="rounded-md bg-surface-warm px-2.5 py-1 text-[11px] font-medium text-ink-muted whitespace-nowrap">
                          {dest.recommendedDays}
                        </span>
                      </div>

                      <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-ink-muted">
                        {dest.tagline}
                      </p>

                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        {dest.highlights.slice(0, 3).map((item) => (
                          <span
                            key={item}
                            className="rounded-md border border-border/70 bg-surface px-2.5 py-0.5 text-[11px] text-ink-muted"
                          >
                            {item}
                          </span>
                        ))}
                      </div>

                      <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-4 mt-5">
                        <span className="text-xs text-ink-soft tabular-nums">
                          {totalCards} curated places
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenDestination(dest.id)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-teal uppercase transition group-hover:translate-x-0.5"
                        >
                          Explore
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
