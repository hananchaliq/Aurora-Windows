import React from 'react';

interface KaraokeLineTextProps {
  text: string;
  lineStart: number;
  lineEnd: number;
  currentTime: number;
  isActive: boolean;
  isPast: boolean;
  isSynced?: boolean;
  size?: 'lg' | 'md';
}

/**
 * Silky iOS Apple Music-grade word-by-word karaoke renderer with smooth continuous
 * horizontal wipe fill + subtle active micro-lift (cleanly supports unsynced plain lyrics too).
 */
export const KaraokeLineText: React.FC<KaraokeLineTextProps> = ({
  text,
  lineStart,
  lineEnd,
  currentTime,
  isActive,
  isPast,
  isSynced = true,
  size = 'lg',
}) => {
  const fontClass =
    size === 'lg'
      ? isActive
        ? 'font-display text-[26px] leading-[1.3] font-bold tracking-[-0.025em]'
        : 'font-display text-[21px] leading-[1.36] font-semibold tracking-[-0.018em]'
      : isActive
        ? 'font-display text-[17px] leading-[1.34] font-bold tracking-[-0.02em]'
        : 'font-display text-[14.5px] leading-[1.42] font-semibold tracking-[-0.01em]';

  if (!isSynced) {
    return (
      <span
        className={`block ${
          size === 'lg'
            ? 'font-display text-[21px] leading-[1.42] font-semibold tracking-[-0.016em]'
            : 'font-display text-[14.5px] leading-[1.46] font-medium tracking-[-0.01em]'
        } text-white/[0.86]`}
      >
        {text}
      </span>
    );
  }

  if (!isActive) {
    return (
      <span
        className={`block transition-colors duration-300 ease-out ${fontClass} ${
          isPast ? 'text-white/[0.28]' : 'text-white/[0.46] group-hover:text-white/80'
        }`}
      >
        {text}
      </span>
    );
  }

  const words = text.split(' ');
  if (words.length <= 1) {
    return <span className={`block ${fontClass} text-white`}>{text}</span>;
  }

  const span = Math.max(0.85, Math.min(8.5, lineEnd - lineStart));
  const elapsed = Math.max(0, currentTime + 0.14 - lineStart);
  const progress = Math.max(0, Math.min(1, elapsed / span));
  const totalChars = Math.max(
    1,
    words.reduce((acc, w) => acc + w.length + 1, 0)
  );

  let offset = 0;
  return (
    <span className={`block ${fontClass}`}>
      {words.map((word, idx) => {
        const startFrac = offset / totalChars;
        const wordSpanFrac = Math.max(0.03, word.length / totalChars);
        offset += word.length + 1;

        const wordProgress = Math.max(0, Math.min(1, (progress - startFrac) / wordSpanFrac));
        const fillPct = Math.round(wordProgress * 100);
        const isLit = wordProgress > 0.05;

        return (
          <React.Fragment key={idx}>
            <span
              className="inline-block transition-transform duration-200 ease-out will-change-transform"
              style={{
                transform: isLit ? 'translate3d(0, -0.5px, 0)' : 'translate3d(0, 0, 0)',
                backgroundImage:
                  fillPct >= 99
                    ? undefined
                    : fillPct <= 1
                      ? undefined
                      : `linear-gradient(90deg, #ffffff 0%, #ffffff ${fillPct}%, rgba(255,255,255,0.38) ${Math.min(100, fillPct + 16)}%, rgba(255,255,255,0.38) 100%)`,
                WebkitBackgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                backgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                WebkitTextFillColor: fillPct > 1 && fillPct < 99 ? 'transparent' : undefined,
                color: fillPct >= 99 ? '#ffffff' : fillPct <= 1 ? 'rgba(255,255,255,0.38)' : undefined,
              }}
            >
              {word}
            </span>
            {idx < words.length - 1 ? ' ' : ''}
          </React.Fragment>
        );
      })}
    </span>
  );
};
