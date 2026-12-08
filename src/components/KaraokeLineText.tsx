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
 * Exact 1:1 Aurora iOS word-by-word karaoke renderer (SyncedLyricsView.swift)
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
        ? 'text-[25px] leading-[1.32] font-extrabold tracking-tight'
        : 'text-[20px] leading-[1.36] font-bold tracking-tight'
      : isActive
        ? 'text-[16.5px] leading-[1.35] font-extrabold tracking-tight'
        : 'text-[14.5px] leading-[1.4] font-semibold';

  if (!isActive) {
    return (
      <span
        className={`block transition-all duration-300 ${fontClass} ${
          isPast ? 'text-white/30' : 'text-white/50 group-hover:text-white/80'
        }`}
      >
        {text}
      </span>
    );
  }

  const words = text.split(' ');
  if (words.length <= 1) {
    return (
      <span
        className={`block ${fontClass} text-white drop-shadow-[0_0_16px_rgba(107,220,255,0.28)]`}
      >
        {text}
      </span>
    );
  }

  const span = Math.max(0.9, Math.min(8.5, lineEnd - lineStart));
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

        let colorClass = 'text-white/[0.42]';
        if (progress >= midFrac) {
          colorClass = 'text-white drop-shadow-[0_0_14px_rgba(255,255,255,0.28)]';
        } else if (progress >= startFrac) {
          colorClass = 'text-[#6bdcff] drop-shadow-[0_0_14px_rgba(107,220,255,0.55)]';
        }

        return (
          <span key={idx} className={`transition-colors duration-150 ${colorClass}`}>
            {word}
            {idx < words.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </span>
  );
};
