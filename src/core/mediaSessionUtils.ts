export interface SafeMediaPositionState {
  duration: number;
  playbackRate: number;
  position: number;
}

export function buildMediaPositionState(
  positionSec: number,
  durationSec: number,
  playbackRate: number
): SafeMediaPositionState | null {
  if (
    !Number.isFinite(durationSec) ||
    durationSec <= 0 ||
    !Number.isFinite(positionSec) ||
    !Number.isFinite(playbackRate) ||
    playbackRate <= 0
  ) {
    return null;
  }
  const clampedPosition = Math.max(0, Math.min(durationSec, positionSec));
  return {
    duration: durationSec,
    playbackRate,
    position: clampedPosition,
  };
}
