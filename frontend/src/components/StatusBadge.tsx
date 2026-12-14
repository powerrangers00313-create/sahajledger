interface StatusBadgeProps {
  variant: 'paid' | 'partial' | 'unpaid' | 'advance' | 'neutral';
  label: string;
}

const STYLES: Record<StatusBadgeProps['variant'], string> = {
  paid: 'bg-[#ecfdf5] text-[#059669] border-[#a7f3d0]',
  partial: 'bg-[#fffbeb] text-[#d97706] border-[#fde68a]',
  unpaid: 'bg-[#fff1f2] text-[#e11d48] border-[#fecdd3]',
  advance: 'bg-sky-50 text-sky-700 border-sky-200',
  neutral: 'bg-slate-100 text-[#475569] border-slate-200',
};

export function StatusBadge({ variant, label }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STYLES[variant]}`}
    >
      {label}
    </span>
  );
}
