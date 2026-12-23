interface SegmentedBarProps {
  percent: number;
  segments?: number;
  heightClass?: string;
  tone?: 'emerald' | 'white';
}

export function SegmentedBar({
  percent,
  segments = 24,
  heightClass = 'h-2.5',
  tone = 'white',
}: SegmentedBarProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  const filledCount = Math.round((clamped / 100) * segments);
  const nearMax = clamped >= 90 && filledCount > 0;

  return (
    <div
      className="flex items-center gap-[3px] w-full"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }, (_, i) => {
        const isFilled = i < filledCount;
        const isLastActive = nearMax && i === filledCount - 1;

        return (
          <span
            key={i}
            style={{
              backgroundColor: isFilled
                ? tone === 'emerald'
                  ? 'var(--accent-emerald)'
                  : 'var(--segment-white)'
                : 'var(--segment-empty)',
              boxShadow: isFilled && tone === 'emerald' ? 'var(--accent-emerald-glow)' : undefined,
            }}
            className={`flex-1 rounded-[1px] ${heightClass} transition-all duration-300 ${
              isLastActive ? 'animate-pulse' : ''
            }`}
          />
        );
      })}
    </div>
  );
}
