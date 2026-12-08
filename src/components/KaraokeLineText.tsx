import React from 'react';

interface KaraokeLineTextProps {
  text: string;
  lineStart: number;
  lineEnd: number;
  currentTime: number;
  isActive: boolean;
  isPast: boolean;
  size?: 'lg' | 'md';
}

/**
 * Apple Music / Spotify-grade matte word-by-word karaoke renderer (ZERO alay neon glow!)
 */
export const KaraokeLineText: React.FC<KaraokeLineTextProps> = ({
  text,
  lineStart,
  lineEnd,
  currentTime,
  isActive,
  isPast,
  size = 'lg',
}) => {
  const fontClass =
    size === 'lg'
      ? isActive
        ? 'font-display text-[26px] leading-[1.28] font-bold tracking-[-0.025em]'
        : 'font-display text-[21px] leading-[1.34] font-semibold tracking-[-0.018em]'
      : isActive
        ? 'font-display text-[17px] leading-[1.32] font-bold tracking-[-0.02em]'
        : 'font-display text-[14.5px] leading-[1.4] font-semibold tracking-[-0.01em]';

  if (!isActive) {
    return (
      <span
        className={`block transition-colors duration-200 ${fontClass} ${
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
        offset += word.length + 1;
        const midFrac = (offset - word.length * 0.45) / totalChars;

        let colorClass = 'text-white/[0.38]';
        if (progress >= midFrac) {
          colorClass = 'text-white';
        } else if (progress >= startFrac) {
          colorClass = 'text-white/[0.86]';
        }

        return (
          <span key={idx} className={`transition-colors duration-100 ${colorClass}`}>
            {word}
            {idx < words.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </span>
  );
};
