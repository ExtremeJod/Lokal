import type { AttractionCategory } from '../types/travel';

const STYLES: Record<AttractionCategory, string> = {
  Historical: 'bg-[#F4EBE1] text-[#6D4C32] border-[#E4D3BE]',
  Nature: 'bg-sage-soft text-sage border-[#CBE3D6]',
  Adventure: 'bg-teal-soft text-teal border-[#C3DFDF]',
  Food: 'bg-terracotta-soft text-terracotta border-[#F0D3C8]',
  Culture: 'bg-sky-soft text-[#2B688E] border-[#C9E1F0]',
  Shopping: 'bg-[#F4EFE6] text-[#66563D] border-[#E4DAC7]',
  'Hidden Gems': 'bg-[#ECF2F5] text-[#3B5B6B] border-[#CEDCE3]',
};

interface CategoryBadgeProps {
  category: AttractionCategory;
  className?: string;
}

export function CategoryBadge({ category, className = '' }: CategoryBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STYLES[category]} ${className}`}
    >
      {category}
    </span>
  );
}
