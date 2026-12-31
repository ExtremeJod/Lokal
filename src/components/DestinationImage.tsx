import { useEffect, useState } from 'react';
import { isSafeUrl } from '../utils/sanitize';
import type { AttractionCategory } from '../types/travel';

const PALETTES: Record<
  string,
  { skyTop: string; skyBottom: string; ridgeFar: string; ridgeNear: string; accent: string; water?: string; motif: 'palace' | 'fort' | 'peaks' | 'ghats' | 'coast' | 'arch' | 'garden' }
> = {
  udaipur: {
    skyTop: '#DCEBF5',
    skyBottom: '#F7EFE3',
    ridgeFar: '#B7CDD9',
    ridgeNear: '#84A8B8',
    accent: '#FAF4EA',
    water: '#78ABC5',
    motif: 'palace',
  },
  jaipur: {
    skyTop: '#DFECF6',
    skyBottom: '#FAEDE4',
    ridgeFar: '#D8B7A6',
    ridgeNear: '#C98A74',
    accent: '#E8B7A2',
    motif: 'palace',
  },
  jodhpur: {
    skyTop: '#C9E1F3',
    skyBottom: '#F4EAE0',
    ridgeFar: '#99B8CE',
    ridgeNear: '#5B9EC9',
    accent: '#D5B28D',
    motif: 'fort',
  },
  manali: {
    skyTop: '#D4E7F5',
    skyBottom: '#EEF5F2',
    ridgeFar: '#A3C1D4',
    ridgeNear: '#52806E',
    accent: '#FFFFFF',
    water: '#5B9EC9',
    motif: 'peaks',
  },
  shimla: {
    skyTop: '#DAEBF6',
    skyBottom: '#F4F3EC',
    ridgeFar: '#9DB8C4',
    ridgeNear: '#4E7C69',
    accent: '#EFE5D6',
    motif: 'peaks',
  },
  mussoorie: {
    skyTop: '#D7E8F2',
    skyBottom: '#F3F2EA',
    ridgeFar: '#92B1B9',
    ridgeNear: '#5E8A74',
    accent: '#FBF8F1',
    motif: 'peaks',
  },
  rishikesh: {
    skyTop: '#D5EBF4',
    skyBottom: '#F2F5EF',
    ridgeFar: '#8BB3AF',
    ridgeNear: '#3B7A5E',
    accent: '#FFFFFF',
    water: '#2F8B8A',
    motif: 'ghats',
  },
  amritsar: {
    skyTop: '#DDECF5',
    skyBottom: '#FBF4E4',
    ridgeFar: '#E6D6BC',
    ridgeNear: '#D4B06A',
    accent: '#F4F0E8',
    water: '#6DA4C4',
    motif: 'palace',
  },
  ludhiana: {
    skyTop: '#E2EEF4',
    skyBottom: '#F7EFE2',
    ridgeFar: '#B8C9B5',
    ridgeNear: '#6B9275',
    accent: '#E5D3B3',
    motif: 'garden',
  },
  chandigarh: {
    skyTop: '#D4E8F5',
    skyBottom: '#F5F4EE',
    ridgeFar: '#A6C0C8',
    ridgeNear: '#5E8D7B',
    accent: '#ECE6DB',
    water: '#6FA9C9',
    motif: 'garden',
  },
  goa: {
    skyTop: '#D4EBF5',
    skyBottom: '#FAF2E1',
    ridgeFar: '#89BDD1',
    ridgeNear: '#48939A',
    accent: '#E8D2AC',
    water: '#3E9BA6',
    motif: 'coast',
  },
  varanasi: {
    skyTop: '#E2EBF2',
    skyBottom: '#FBEBD6',
    ridgeFar: '#D2C0AA',
    ridgeNear: '#C8A582',
    accent: '#E6D4BC',
    water: '#7AA3B9',
    motif: 'ghats',
  },
  agra: {
    skyTop: '#DCEBF5',
    skyBottom: '#F7F1E7',
    ridgeFar: '#C7D3D8',
    ridgeNear: '#94B09B',
    accent: '#FFFFFF',
    water: '#7BB0CC',
    motif: 'arch',
  },
};

const CATEGORY_TINTS: Record<AttractionCategory, string> = {
  Historical: '#B98E6B',
  Nature: '#3B7A5E',
  Adventure: '#1F7A7A',
  Food: '#C27456',
  Culture: '#5B9EC9',
  Shopping: '#9B7C5E',
  'Hidden Gems': '#5B7C8C',
};

interface DestinationArtworkProps {
  destinationId: string;
  label?: string;
  category?: AttractionCategory;
  className?: string;
}

/**
 * Calm, editorial SVG travel poster fallback used whenever a destination
 * or attraction photo is unavailable offline.
 */
export function DestinationArtwork({
  destinationId,
  label,
  category,
  className = '',
}: DestinationArtworkProps) {
  const p = PALETTES[destinationId] ?? PALETTES.udaipur;
  const gradId = `sky-${destinationId}-${category ?? 'cover'}`.replace(/[^a-zA-Z0-9-]/g, '');
  const accentColor = category ? CATEGORY_TINTS[category] : p.ridgeNear;

  return (
    <div className={`relative overflow-hidden bg-surface-warm ${className}`}>
      <svg
        viewBox="0 0 800 560"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        role="img"
        aria-label={label ? `Illustration for ${label}` : 'Travel destination illustration'}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={p.skyTop} />
            <stop offset="100%" stopColor={p.skyBottom} />
          </linearGradient>
        </defs>
        <rect width="800" height="560" fill={`url(#${gradId})`} />
        <circle cx="625" cy="145" r="56" fill="#FFFFFF" fillOpacity="0.65" />

        {p.motif === 'peaks' && (
          <>
            <path d="M0 370 L170 215 L310 315 L480 185 L650 295 L800 220 L800 560 L0 560 Z" fill={p.ridgeFar} />
            <path d="M170 215 L215 256 L178 265 L146 250 Z" fill={p.accent} fillOpacity="0.88" />
            <path d="M480 185 L540 236 L494 248 L452 225 Z" fill={p.accent} fillOpacity="0.9" />
            <path d="M0 415 Q200 330 410 400 T800 365 L800 560 L0 560 Z" fill={p.ridgeNear} />
            {p.water && (
              <path d="M220 560 Q360 470 430 415 Q475 450 560 560 Z" fill={p.water} fillOpacity="0.65" />
            )}
          </>
        )}

        {p.motif === 'palace' && (
          <>
            <path d="M0 340 Q180 280 390 325 T800 310 L800 560 L0 560 Z" fill={p.ridgeFar} />
            <g transform="translate(150 210)">
              <rect x="40" y="75" width="420" height="115" rx="6" fill={p.accent} />
              <rect x="95" y="45" width="90" height="40" rx="4" fill={p.accent} />
              <rect x="315" y="45" width="90" height="40" rx="4" fill={p.accent} />
              <path d="M185 75 Q250 15 315 75 Z" fill={p.accent} />
              <path d="M95 45 Q140 8 185 45 Z" fill={p.ridgeNear} fillOpacity="0.6" />
              <path d="M315 45 Q360 8 405 45 Z" fill={p.ridgeNear} fillOpacity="0.6" />
              <path d="M225 190 L225 125 Q250 96 275 125 L275 190 Z" fill={p.ridgeNear} fillOpacity="0.45" />
              <rect x="95" y="120" width="22" height="36" rx="11" fill={p.ridgeNear} fillOpacity="0.28" />
              <rect x="140" y="120" width="22" height="36" rx="11" fill={p.ridgeNear} fillOpacity="0.28" />
              <rect x="338" y="120" width="22" height="36" rx="11" fill={p.ridgeNear} fillOpacity="0.28" />
              <rect x="383" y="120" width="22" height="36" rx="11" fill={p.ridgeNear} fillOpacity="0.28" />
            </g>
            <rect y="398" width="800" height="162" fill={p.water ?? p.ridgeNear} fillOpacity="0.72" />
            <path d="M120 442 Q400 456 680 442" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="3" fill="none" />
            <path d="M210 478 Q400 488 590 478" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="2.5" fill="none" />
          </>
        )}

        {p.motif === 'fort' && (
          <>
            <path d="M0 325 L120 270 L560 245 L720 315 L800 325 L800 560 L0 560 Z" fill={p.accent} />
            <rect x="180" y="175" width="320" height="90" fill={p.accent} />
            <path d="M180 175 L180 155 L205 155 L205 175 L230 175 L230 155 L255 155 L255 175 L445 175 L445 155 L470 155 L470 175 L495 175 L495 155 L500 155 L500 175" fill={p.accent} />
            <g fill={p.ridgeNear} fillOpacity="0.78">
              <rect x="70" y="385" width="76" height="80" rx="6" />
              <rect x="160" y="355" width="94" height="110" rx="6" />
              <rect x="275" y="392" width="66" height="72" rx="6" />
              <rect x="358" y="348" width="108" height="118" rx="6" />
              <rect x="485" y="378" width="84" height="86" rx="6" />
              <rect x="590" y="362" width="98" height="102" rx="6" />
            </g>
            <rect y="458" width="800" height="102" fill={p.ridgeFar} fillOpacity="0.7" />
          </>
        )}

        {p.motif === 'arch' && (
          <>
            <path d="M0 390 Q400 370 800 390 L800 560 L0 560 Z" fill={p.ridgeNear} fillOpacity="0.45" />
            <g transform="translate(190 150)">
              <rect x="85" y="135" width="250" height="115" rx="6" fill={p.accent} />
              <path d="M140 135 Q210 22 280 135 Z" fill={p.accent} />
              <rect x="208" y="25" width="4" height="32" fill={p.ridgeFar} />
              <path d="M170 250 L170 185 Q210 140 250 185 L250 250 Z" fill={p.ridgeFar} fillOpacity="0.45" />
              <rect x="30" y="110" width="14" height="140" rx="4" fill={p.accent} />
              <rect x="376" y="110" width="14" height="140" rx="4" fill={p.accent} />
            </g>
            <rect x="355" y="400" width="90" height="160" fill={p.water ?? '#7BB0CC'} fillOpacity="0.75" />
            <line x1="355" y1="400" x2="310" y2="560" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="6" />
            <line x1="445" y1="400" x2="490" y2="560" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="6" />
          </>
        )}

        {p.motif === 'ghats' && (
          <>
            <path d="M0 295 Q220 250 430 285 T800 260 L800 390 L0 390 Z" fill={p.ridgeFar} />
            <path d="M0 330 L260 330 L260 355 L520 355 L520 380 L800 380 L800 410 L0 410 Z" fill={p.accent} />
            <rect x="90" y="245" width="76" height="85" rx="4" fill={p.ridgeNear} fillOpacity="0.75" />
            <path d="M90 245 Q128 190 166 245 Z" fill={p.ridgeNear} fillOpacity="0.75" />
            <rect y="395" width="800" height="165" fill={p.water ?? '#2F8B8A'} fillOpacity="0.75" />
            <path d="M510 435 Q560 462 630 435 L615 450 Q560 472 522 450 Z" fill="#FFFFFF" fillOpacity="0.82" />
          </>
        )}

        {p.motif === 'coast' && (
          <>
            <rect y="320" width="800" height="135" fill={p.water ?? '#3E9BA6'} fillOpacity="0.78" />
            <path d="M0 420 Q230 375 460 430 T800 405 L800 560 L0 560 Z" fill={p.accent} />
            <path d="M120 470 Q150 320 110 210" stroke="#3B7A5E" strokeWidth="14" strokeLinecap="round" fill="none" />
            <path d="M110 210 Q175 180 225 220" stroke="#3B7A5E" strokeWidth="10" strokeLinecap="round" fill="none" />
            <path d="M110 210 Q45 190 20 240" stroke="#3B7A5E" strokeWidth="10" strokeLinecap="round" fill="none" />
            <path d="M110 210 Q150 245 170 290" stroke="#4D8E70" strokeWidth="9" strokeLinecap="round" fill="none" />
          </>
        )}

        {p.motif === 'garden' && (
          <>
            <path d="M0 320 Q220 265 440 315 T800 295 L800 400 L0 400 Z" fill={p.ridgeFar} />
            <rect y="395" width="800" height="165" fill={p.water ?? '#6FA9C9'} fillOpacity="0.65" />
            <circle cx="155" cy="360" r="68" fill={p.ridgeNear} fillOpacity="0.75" />
            <circle cx="245" cy="378" r="52" fill="#4E836D" fillOpacity="0.75" />
            <circle cx="620" cy="368" r="60" fill={p.ridgeNear} fillOpacity="0.72" />
            <path d="M350 395 L350 325 L455 325 L455 395 Z" fill={p.accent} />
            <circle cx="402" cy="355" r="20" fill={accentColor} fillOpacity="0.45" />
          </>
        )}
      </svg>
    </div>
  );
}

interface DestinationImageProps {
  src?: string;
  alt: string;
  destinationId: string;
  category?: AttractionCategory;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}

export function DestinationImage({
  src,
  alt,
  destinationId,
  category,
  className = '',
  imgClassName = 'object-cover',
  priority = false,
}: DestinationImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed || !isSafeUrl(src)) {
    return (
      <DestinationArtwork
        destinationId={destinationId}
        label={alt}
        category={category}
        className={className}
      />
    );
  }

  return (
    <div className={`relative overflow-hidden bg-surface-warm ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full ${imgClassName}`}
      />
    </div>
  );
}
