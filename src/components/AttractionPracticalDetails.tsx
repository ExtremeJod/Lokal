import { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, IndianRupee, MapPin, Phone, Calendar } from 'lucide-react';
import type { Attraction } from '../types/travel';
import { formatDurationMinutes } from '../utils/dates';

interface AttractionPracticalDetailsProps {
  attraction: Attraction;
  destinationName?: string;
}

export function AttractionPracticalDetails({
  attraction,
  destinationName,
}: AttractionPracticalDetailsProps) {
  const [open, setOpen] = useState(false);

  const locationDisplay =
    attraction.address ??
    (destinationName ? `${attraction.area}, ${destinationName}` : `${attraction.area} (${attraction.zone})`);

  const visitingHours =
    attraction.openingTime && attraction.closingTime
      ? `${attraction.openingTime} – ${attraction.closingTime}`
      : attraction.openingTime
        ? `Opens ${attraction.openingTime}`
        : attraction.closingTime
          ? `Closes ${attraction.closingTime}`
          : 'Not available';

  return (
    <div className="border-t border-border/70 pt-2.5">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-xs font-semibold text-teal hover:text-teal-hover"
      >
        <span>Practical location & visiting details</span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-2.5 space-y-2 rounded-2xl bg-surface p-3.5 text-xs text-ink-muted"
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" />
              <div>
                <p className="font-medium text-ink">Visiting hours</p>
                <p>{visitingHours}</p>
                {attraction.weeklyClosedOn && (
                  <p className="text-[11px] text-terracotta">
                    Closed on: {attraction.weeklyClosedOn}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky" />
              <div>
                <p className="font-medium text-ink">Official contact & enquiry</p>
                <p>Phone: {attraction.contactNumber ?? 'Not available'}</p>
                <p className="text-[11px] text-ink-soft">
                  Enquiry hours: {attraction.enquiryHours ?? 'Not available'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" />
              <div>
                <p className="font-medium text-ink">Location / Address</p>
                <p>{locationDisplay}</p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <IndianRupee className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" />
              <div>
                <p className="font-medium text-ink">Entry fee & duration</p>
                <p>Fee: {attraction.entryFee ?? 'Not available'}</p>
                <p className="text-[11px] text-ink-soft tabular-nums">
                  Est. visit: {formatDurationMinutes(attraction.estimatedDurationMinutes)}
                </p>
              </div>
            </div>
          </div>

          {(attraction.bestSeasons?.length || attraction.seasonalNote) && (
            <div className="flex items-start gap-2 border-t border-border/60 pt-2">
              <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky" />
              <div>
                <p className="font-medium text-ink">Seasonal relevance</p>
                {attraction.bestSeasons?.length ? (
                  <p>Best in: {attraction.bestSeasons.join(', ')}</p>
                ) : null}
                {attraction.seasonalNote ? <p>{attraction.seasonalNote}</p> : null}
              </div>
            </div>
          )}

          <p className="border-t border-border/60 pt-2 text-[11px] text-ink-soft">
            Note: Unverified timings, fees, or contact details are marked “Not available” rather than estimated.
          </p>
        </div>
      )}
    </div>
  );
}
