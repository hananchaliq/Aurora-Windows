import React from 'react';
import type { LyricWord } from '../types/music';

interface KaraokeLineTextProps {
  text: string;
  words?: LyricWord[];
  lineStart: number;
  lineEnd: number;
  currentTime: number;
  playbackRate?: number;
  timingOffsetSeconds?: number;
  isActive: boolean;
  isPast: boolean;
  isSynced?: boolean;
  size?: 'lg' | 'md';
}

const CJK_OR_THAI_RE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]/;
const RTL_RE = /[\u0590-\u08FF\uFB1D-\uFEFC]/;

type GraphemeSegmenterCtor = new (
  locales?: string | string[],
  options?: { granularity: 'grapheme' }
) => { segment(input: string): Iterable<{ segment: string }> };

function splitGraphemes(input: string): string[] {
  const SegmenterCtor = (Intl as unknown as { Segmenter?: GraphemeSegmenterCtor }).Segmenter;
  if (typeof SegmenterCtor === 'function') {
    const seg = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(input), (item) => item.segment);
  }
  return Array.from(input);
}

/**
 * Silky Apple Music-grade karaoke line renderer:
 * - Constant font-size & line-height between active/inactive states (ZERO layout reflow jitter!)
 * - Supports Enhanced LRC per-word timestamps, Latin word sweep, and CJK/Korean/Japanese/Thai character sweep
 * - Uses realistic vocal-paced span (`min(lineSpan, clamp(1.4, text.length * 0.085, 5.5))`)
 */
export const KaraokeLineText: React.FC<KaraokeLineTextProps> = ({
  text,
  words: elrcWords,
  lineStart,
  lineEnd,
  currentTime,
  playbackRate = 1.0,
  timingOffsetSeconds = 0,
  isActive,
  isPast,
  isSynced = true,
  size = 'lg',
}) => {
  // Identical font metrics for active & inactive — visual emphasis uses GPU scale/opacity in parent!
  const fontClass =
    size === 'lg'
      ? 'font-display text-[23px] leading-[1.36] font-bold tracking-[-0.022em]'
      : 'font-display text-[15.5px] leading-[1.42] font-semibold tracking-[-0.014em]';
  const isRtl = RTL_RE.test(text);
  const sweepDir = isRtl ? '270deg' : '90deg';
  const dirAttr = isRtl ? 'rtl' : undefined;

  if (!isSynced) {
    return (
      <span
        dir={dirAttr}
        className={`block ${
          size === 'lg'
            ? 'font-display text-[20px] leading-[1.45] font-semibold tracking-[-0.016em]'
            : 'font-display text-[14.5px] leading-[1.48] font-medium tracking-[-0.01em]'
        } text-white/[0.88]`}
      >
        {text}
      </span>
    );
  }

  if (!isActive) {
    return (
      <span
        dir={dirAttr}
        className={`block transition-colors duration-200 ease-out ${fontClass} ${
          isPast ? 'text-white/[0.34]' : 'text-white/[0.54] group-hover:text-white/[0.86]'
        }`}
      >
        {text}
      </span>
    );
  }

  if (text === '•••') {
    return <span className={`block ${fontClass} text-white/80 tracking-[0.22em]`}>•••</span>;
  }

  const safeRate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1.0;
  const effectiveTime = currentTime + timingOffsetSeconds + 0.15 * safeRate;

  // 1) Enhanced LRC exact per-word timing path
  if (elrcWords && elrcWords.length >= 2) {
    return (
      <span dir={dirAttr} className={`block ${fontClass}`}>
        {elrcWords.map((w, idx) => {
          const wStart = w.timeSeconds;
          const nextStart = elrcWords[idx + 1]?.timeSeconds ?? Math.min(lineEnd, wStart + 0.55);
          const wSpan = Math.max(0.14, Math.min(2.2, nextStart - wStart));
          const wProg = Math.max(0, Math.min(1, (effectiveTime - wStart) / wSpan));
          const fillPct = Math.round(wProg * 100);
          return (
            <span
              key={idx}
              className="inline"
              style={{
                backgroundImage:
                  fillPct >= 99 || fillPct <= 1
                    ? undefined
                    : `linear-gradient(${sweepDir}, #ffffff 0%, #ffffff ${fillPct}%, rgba(255,255,255,0.40) ${Math.min(100, fillPct + 14)}%, rgba(255,255,255,0.40) 100%)`,
                WebkitBackgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                backgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                WebkitTextFillColor: fillPct > 1 && fillPct < 99 ? 'transparent' : undefined,
                color: fillPct >= 99 ? '#ffffff' : fillPct <= 1 ? 'rgba(255,255,255,0.40)' : undefined,
              }}
            >
              {w.text}
            </span>
          );
        })}
      </span>
    );
  }

  // 2) Standard LRC vocal-paced sweep: word-level for spaced & RTL text (preserves Arabic cursive shaping),
  //    grapheme-safe character-level for CJK/Japanese/Korean/Thai
  const rawLineSpan = Math.max(0.6, lineEnd - lineStart);
  const vocalSpan = Math.min(rawLineSpan, Math.min(5.5, Math.max(1.4, text.length * 0.085)));
  const elapsed = Math.max(0, effectiveTime - lineStart);
  const progress = Math.max(0, Math.min(1, elapsed / vocalSpan));

  const spaceWords = text.split(' ').filter((w) => w.length > 0);
  const useCharLevel = !isRtl && (spaceWords.length <= 1 || (!text.includes(' ') && CJK_OR_THAI_RE.test(text)));

  if (useCharLevel) {
    const chars = splitGraphemes(text);
    if (chars.length <= 1) {
      return <span className={`block ${fontClass} text-white`}>{text}</span>;
    }
    const total = chars.length;
    return (
      <span className={`block ${fontClass}`}>
        {chars.map((ch, idx) => {
          const startFrac = idx / total;
          const charSpanFrac = Math.max(0.02, 1 / total);
          const charProg = Math.max(0, Math.min(1, (progress - startFrac) / charSpanFrac));
          const fillPct = Math.round(charProg * 100);
          return (
            <span
              key={idx}
              className="inline"
              style={{
                backgroundImage:
                  fillPct >= 99 || fillPct <= 1
                    ? undefined
                    : `linear-gradient(90deg, #ffffff 0%, #ffffff ${fillPct}%, rgba(255,255,255,0.40) ${Math.min(100, fillPct + 18)}%, rgba(255,255,255,0.40) 100%)`,
                WebkitBackgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                backgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                WebkitTextFillColor: fillPct > 1 && fillPct < 99 ? 'transparent' : undefined,
                color: fillPct >= 99 ? '#ffffff' : fillPct <= 1 ? 'rgba(255,255,255,0.40)' : undefined,
              }}
            >
              {ch}
            </span>
          );
        })}
      </span>
    );
  }

  const totalChars = Math.max(
    1,
    spaceWords.reduce((acc, w) => acc + w.length + 1, 0)
  );

  let offset = 0;
  return (
    <span dir={dirAttr} className={`block ${fontClass}`}>
      {spaceWords.map((word, idx) => {
        const startFrac = offset / totalChars;
        const wordSpanFrac = Math.max(0.03, word.length / totalChars);
        offset += word.length + 1;

        const wordProgress = Math.max(0, Math.min(1, (progress - startFrac) / wordSpanFrac));
        const fillPct = Math.round(wordProgress * 100);

        return (
          <React.Fragment key={idx}>
            <span
              className="inline-block"
              style={{
                backgroundImage:
                  fillPct >= 99 || fillPct <= 1
                    ? undefined
                    : `linear-gradient(${sweepDir}, #ffffff 0%, #ffffff ${fillPct}%, rgba(255,255,255,0.40) ${Math.min(100, fillPct + 16)}%, rgba(255,255,255,0.40) 100%)`,
                WebkitBackgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                backgroundClip: fillPct > 1 && fillPct < 99 ? 'text' : undefined,
                WebkitTextFillColor: fillPct > 1 && fillPct < 99 ? 'transparent' : undefined,
                color: fillPct >= 99 ? '#ffffff' : fillPct <= 1 ? 'rgba(255,255,255,0.40)' : undefined,
              }}
            >
              {word}
            </span>
            {idx < spaceWords.length - 1 ? ' ' : ''}
          </React.Fragment>
        );
      })}
    </span>
  );
};
