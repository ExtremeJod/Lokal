interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal text-white shadow-sm"
        aria-hidden="true"
      >
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
          <path
            d="M14 4.5C9.58 4.5 6 8.08 6 12.5C6 18.4 14 23.5 14 23.5C14 23.5 22 18.4 22 12.5C22 8.08 18.42 4.5 14 4.5Z"
            fill="currentColor"
          />
          <circle cx="14" cy="12.2" r="3.4" fill="#5B9EC9" />
          <circle cx="14" cy="12.2" r="1.4" fill="#FFFFFF" />
        </svg>
      </span>
      {!compact && (
        <span className="text-[1.125rem] font-bold tracking-[0.06em] text-ink">
          LOKAL
        </span>
      )}
    </span>
  );
}
