interface BrandLogoProps {
  compact?: boolean;
  variant?: 'header' | 'full';
}

export function BrandLogo({ compact = false, variant = 'header' }: BrandLogoProps) {
  if (variant === 'full') {
    return (
      <img
        src="/lokal-logo.png"
        alt="LOKAL — Discover, Plan, Travel"
        className="h-24 w-auto object-contain select-none sm:h-28"
      />
    );
  }

  return (
    <span className="inline-flex items-center gap-2 select-none">
      <img
        src="/lokal-mark.png"
        alt="LOKAL"
        className="h-9 w-auto object-contain"
      />
      {!compact && (
        <span className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#182436]">
          lokal
        </span>
      )}
    </span>
  );
}
