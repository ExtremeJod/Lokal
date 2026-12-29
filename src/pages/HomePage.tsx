import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, Compass, MapPin, Search, X } from 'lucide-react';
import { DESTINATIONS, REGIONS } from '../data/destinations';
import { getAttractionsForDestination } from '../data/attractions';
import { DestinationImage } from '../components/DestinationImage';
import { useApp } from '../context/AppContext';

export function HomePage() {
  const [query, setQuery] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const { setActiveDestination, getOrCreateSession } = useApp();
  const navigate = useNavigate();

  const featuredDestinations = useMemo(
    () => DESTINATIONS.filter((d) => d.featured),
    [],
  );

  const filteredDestinations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESTINATIONS.filter((d) => {
      const matchesRegion = selectedRegion === 'all' || d.stateId === selectedRegion;
      if (!matchesRegion) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.stateName.toLowerCase().includes(q) ||
        d.tagline.toLowerCase().includes(q) ||
        d.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [query, selectedRegion]);

  const handleOpenDestination = (destinationId: string) => {
    setActiveDestination(destinationId);
    navigate(`/destination/${destinationId}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      {/* Editorial Hero */}
      <section className="grid items-center gap-8 pb-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:pb-14">
        <div className="space-y-6">
          <div className="space-y-3">
            <h1 className="font-serif text-4xl leading-[1.08] font-medium tracking-[-0.02em] text-ink sm:text-5xl lg:text-[3.5rem]">
              Plan trips that move at your pace across India.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-ink-muted sm:text-[1.0625rem]">
              Explore curated cities and hill towns, swipe right to shortlist places that speak to you, and turn them into a realistic day-by-day plan saved right on your device.
            </p>
          </div>

          {/* Destination Search Bar */}
          <div className="relative max-w-lg">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Udaipur, Manali, Goa, Rajasthan..."
              aria-label="Search destination"
              className="h-13 w-full rounded-full border border-border bg-white pr-11 pl-11 text-sm text-ink shadow-card placeholder:text-ink-soft focus:border-teal focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1.5 text-ink-soft hover:bg-surface-warm hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleOpenDestination('udaipur')}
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

      {/* Featured Destinations Strip */}
      {!query && selectedRegion === 'all' && (
        <section aria-labelledby="featured-heading" className="py-6 sm:py-8">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 id="featured-heading" className="text-xl font-semibold tracking-[-0.015em] text-ink sm:text-2xl">
                Featured destinations
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Curated starting points ready to swipe and schedule.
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
              {query ? `Results for "${query}"` : 'Explore by state & city'}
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

                    <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-4 mt-4">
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

      {/* Lightweight How It Works */}
      <section className="mt-4 rounded-3xl border border-border/80 bg-white p-6 shadow-card sm:p-8">
        <h2 className="text-lg font-semibold text-ink sm:text-xl">How a trip comes together</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          {[
            {
              step: '1',
              title: 'Choose dates & destination',
              desc: 'Pick any arrival and departure date with no weekday restrictions.',
            },
            {
              step: '2',
              title: 'Swipe to build your shortlist',
              desc: 'Swipe right to keep places, left to skip, and undo anytime.',
            },
            {
              step: '3',
              title: 'Generate & edit offline',
              desc: 'Group nearby stops by day, rearrange freely, and save multiple plans.',
            },
          ].map((item) => (
            <div key={item.step} className="flex gap-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-soft text-sm font-semibold text-teal tabular-nums">
                {item.step}
              </span>
              <div>
                <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 border-t border-border/60 pt-4 text-xs text-ink-soft">
          Prototype note: LOKAL uses curated sample datasets stored locally via IndexedDB. Always verify local timings, entry rules, and seasonal access before traveling.
        </p>
      </section>
    </div>
  );
}
