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
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      {/* Editorial Hero */}
      <section className="grid items-center gap-8 pb-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:pb-14">
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="mb-1">
              <BrandLogo variant="full" />
            </div>
            <h1 className="font-serif text-4xl leading-[1.08] font-medium tracking-[-0.02em] text-ink sm:text-5xl lg:text-[3.5rem]">
              Plan trips that move at your pace across India.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-ink-muted sm:text-[1.0625rem]">
              Explore curated cities and hill towns, shortlist places that speak to you, and turn them into a realistic day-by-day plan saved right on your device.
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
              className="h-13 w-full rounded-full border border-border bg-white pr-11 pl-11 text-sm text-ink shadow-card placeholder:text-ink-soft focus:border-teal focus:outline-none"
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
                className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-3xl border border-border bg-white shadow-floating"
              >
                {searchSuggestions.length === 0 ? (
                  <div className="px-4 py-5 text-center">
                    <p className="text-sm font-medium text-ink">
                      No destinations match "{query.trim()}"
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
                            className="h-11 w-14 shrink-0 rounded-xl"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink">{dest.name}</p>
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
              className="inline-flex items-center gap-2 rounded-full bg-teal px-6 py-3 text-sm font-semibold text-white transition hover:bg-teal-hover"
            >
              Start exploring
              <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              to="/saved-trips"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-5 py-3 text-sm font-medium text-ink transition hover:border-sand-dark hover:bg-surface-warm"
            >
              View saved trips
            </Link>
          </div>
        </div>

        {/* Hero Photo Mosaic */}
        <div className="grid grid-cols-12 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => handleOpenDestination('jaipur')}
            className="group relative col-span-7 overflow-hidden rounded-3xl shadow-card-hover focus-visible:outline-none"
          >
            <DestinationImage
              src="/images/jaipur.jpg"
              alt="Jaipur Hawa Mahal"
              destinationId="jaipur"
              priority
              className="aspect-[4/5] w-full"
              imgClassName="object-cover transition duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/65 via-ink/20 to-transparent p-4 text-left">
              <p className="text-sm font-semibold text-white">Jaipur</p>
              <p className="text-xs text-white/85">Rajasthan</p>
            </div>
          </button>
          <div className="col-span-5 flex flex-col gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => handleOpenDestination('manali')}
              className="group relative flex-1 overflow-hidden rounded-3xl shadow-card focus-visible:outline-none"
            >
              <DestinationImage
                src="/images/manali.jpg"
                alt="Manali valley"
                destinationId="manali"
                priority
                className="h-full min-h-[120px] w-full"
                imgClassName="object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/65 to-transparent p-3 text-left">
                <p className="text-xs font-semibold text-white sm:text-sm">Manali</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleOpenDestination('goa')}
              className="group relative flex-1 overflow-hidden rounded-3xl shadow-card focus-visible:outline-none"
            >
              <DestinationImage
                src="/images/goa.jpg"
                alt="Goa shoreline"
                destinationId="goa"
                priority
                className="h-full min-h-[120px] w-full"
                imgClassName="object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/65 to-transparent p-3 text-left">
                <p className="text-xs font-semibold text-white sm:text-sm">Goa</p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Seasonal & Popular Discovery Spotlight (activated by Start Exploring or browsable directly) */}
      {!query && (
        <section
          ref={seasonalSectionRef}
          aria-labelledby="seasonal-heading"
          className={`mb-8 rounded-[28px] border p-5 transition sm:p-7 ${
            seasonalOpen
              ? 'border-teal/35 bg-white shadow-card-hover'
              : 'border-border/80 bg-white shadow-card'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-soft px-3 py-1 text-xs font-semibold text-teal">
                <Sun className="h-3.5 w-3.5" />
                {seasonInfo.monthName} • {seasonInfo.season} picks
              </span>
              <h2
                id="seasonal-heading"
                className="mt-2.5 text-xl font-semibold tracking-[-0.015em] text-ink sm:text-2xl"
              >
                Best destinations for {seasonInfo.season.toLowerCase()} travel
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-ink-muted">{seasonInfo.summary}</p>
            </div>
            <button
              type="button"
              onClick={() => setSeasonalOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-warm sm:self-auto"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal" />
              {seasonalOpen ? 'Show top 4' : 'Explore all seasonal picks'}
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(seasonalOpen ? seasonalDestinations.slice(0, 8) : seasonalDestinations.slice(0, 4)).map(
              (dest) => {
                const topAttractions = getAttractionsForDestination(dest.id, {
                  seasonal: true,
                }).slice(0, 2);
                const isIdealNow = dest.suitableSeasons.includes(seasonInfo.season);
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => handleOpenDestination(dest.id)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-surface/60 text-left transition hover:-translate-y-0.5 hover:border-teal/40 hover:bg-white hover:shadow-card"
                  >
                    <div className="relative">
                      <DestinationImage
                        src={dest.coverImage}
                        alt={dest.name}
                        destinationId={dest.id}
                        className="aspect-[4/3] w-full"
                        imgClassName="object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                      {isIdealNow && (
                        <span className="absolute top-2.5 left-2.5 rounded-full bg-white/92 px-2.5 py-0.5 text-[11px] font-semibold text-sage shadow-sm backdrop-blur">
                          Great in {seasonInfo.season}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-ink">{dest.name}</h3>
                        <span className="text-[11px] text-ink-soft">{dest.stateName}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                        Top now: {topAttractions.map((a) => a.name).join(' • ')}
                      </p>
                      <span className="mt-auto inline-flex items-center gap-1 pt-2.5 text-xs font-semibold text-teal">
                        Explore places
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </button>
                );
              },
            )}
          </div>
        </section>
      )}

      {/* Featured Destinations Strip */}
      {!query && selectedRegion === 'all' && (
        <section aria-labelledby="featured-heading" className="py-4 sm:py-6">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 id="featured-heading" className="text-xl font-semibold tracking-[-0.015em] text-ink sm:text-2xl">
                Featured destinations
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Curated starting points ready to explore and schedule.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featuredDestinations.slice(0, 4).map((dest) => {
              const attractionCount = getAttractionsForDestination(dest.id).length;
              return (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => handleOpenDestination(dest.id)}
                  className="group flex h-full flex-col overflow-hidden rounded-3xl border border-border/80 bg-white text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover"
                >
                  <div className="relative">
                    <DestinationImage
                      src={dest.coverImage}
                      alt={dest.name}
                      destinationId={dest.id}
                      className="aspect-[4/3] w-full"
                      imgClassName="object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                    <span className="absolute top-3 left-3 rounded-full bg-white/92 px-2.5 py-1 text-[11px] font-medium text-ink shadow-sm backdrop-blur">
                      {dest.regionType === 'Union Territory' ? `${dest.stateName} (UT)` : dest.stateName}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="text-base font-semibold text-ink">{dest.name}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                      {dest.tagline}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-3 text-xs text-ink-soft">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {dest.recommendedDays}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-teal">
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
      <section aria-labelledby="popular-heading" className="py-6 sm:py-10">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="popular-heading" className="text-xl font-semibold tracking-[-0.015em] text-ink sm:text-2xl">
              {query ? `Results for "${query.trim()}"` : 'Explore by state & city'}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Union Territories like Chandigarh remain cleanly organized apart from neighboring states.
            </p>
          </div>
          <span className="text-xs font-medium text-ink-soft tabular-nums">
            {filteredDestinations.length}{' '}
            {filteredDestinations.length === 1 ? 'destination' : 'destinations'}
          </span>
        </div>

        {/* Region Filter Chips */}
        <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedRegion('all')}
            className={`shrink-0 rounded-full border px-4 py-2 text-xs font-medium transition ${
              selectedRegion === 'all'
                ? 'border-ink bg-ink text-white'
                : 'border-border bg-white text-ink-muted hover:border-sand-dark hover:text-ink'
            }`}
          >
            All India
          </button>
          {REGIONS.map((region) => (
            <button
              key={region.id}
              type="button"
              onClick={() => setSelectedRegion(region.id)}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-medium transition ${
                selectedRegion === region.id
                  ? 'border-teal bg-teal text-white'
                  : 'border-border bg-white text-ink-muted hover:border-sand-dark hover:text-ink'
              }`}
            >
              {region.type === 'Union Territory' ? `${region.name} (UT)` : region.name}
            </button>
          ))}
        </div>

        {filteredDestinations.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-sand-dark bg-white px-6 py-14 text-center">
            <Compass className="mx-auto h-9 w-9 text-ink-soft" />
            <h3 className="mt-3 text-base font-semibold text-ink">No matching destinations</h3>
            <p className="mt-1 text-sm text-ink-muted">
              Try clearing your search or choosing another state or Union Territory.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedRegion('all');
              }}
              className="mt-4 rounded-full bg-teal px-5 py-2 text-xs font-semibold text-white hover:bg-teal-hover"
            >
              Show all destinations
            </button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDestinations.map((dest) => {
              const savedCount = getOrCreateSession(dest.id).savedAttractionIds.length;
              const totalCards = getAttractionsForDestination(dest.id).length;

              return (
                <article
                  key={dest.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-border/80 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenDestination(dest.id)}
                    className="relative block text-left focus-visible:outline-none"
                  >
                    <DestinationImage
                      src={dest.coverImage}
                      alt={`${dest.name}, ${dest.stateName}`}
                      destinationId={dest.id}
                      className="aspect-[16/10] w-full"
                      imgClassName="object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                    {savedCount > 0 && (
                      <span className="absolute top-3 right-3 rounded-full bg-sage px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                        {savedCount} saved
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold text-ink">{dest.name}</h3>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-soft">
                          <MapPin className="h-3.5 w-3.5" />
                          {dest.regionType === 'Union Territory'
                            ? `${dest.stateName} (Union Territory)`
                            : dest.stateName}
                        </p>
                      </div>
                      <span className="rounded-full bg-surface-warm px-2.5 py-1 text-[11px] font-medium text-ink-muted whitespace-nowrap">
                        {dest.recommendedDays}
                      </span>
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-ink-muted">
                      {dest.tagline}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {dest.highlights.slice(0, 3).map((item) => (
                        <span
                          key={item}
                          className="rounded-full bg-surface px-2.5 py-0.5 text-[11px] text-ink-muted"
                        >
                          {item}
                        </span>
                      ))}
                    </div>

                    <div className="mt-auto mt-4 flex items-center justify-between border-t border-border/60 pt-4">
                      <span className="text-xs text-ink-soft tabular-nums">
                        {totalCards} curated places
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenDestination(dest.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal transition group-hover:translate-x-0.5"
                      >
                        Explore destination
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
  );
}
