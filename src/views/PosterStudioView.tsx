import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Film,
  Upload,
  CheckCircle2,
  Loader2,
  Sparkles,
  Plus,
  X,
  Search,
  Play,
  Pause,
  Layers,
  Smile,
  Sliders,
  LayoutGrid,
  Trash2,
  Smartphone,
  Info,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type DepthCardPlacement,
  type DepthLayoutPresetId,
  type PosterAspectId,
  type PosterEmojiSticker,
  type PosterTemplateId,
  type PosterThemeId,
  type Track,
  type TrackLyrics,
} from '../types/music';
import {
  buildDefaultDepthPlacements,
  clearDepthPosterCaches,
  getCanvasDimensions,
  renderDepthCollagePoster,
} from '../core/depthPosterRenderer';
import auroraWatermarkUrl from '../assets/aurora_watermark.png';
import auroraCardIconUrl from '../assets/aurora_card_icon.png';
import {
  CARD_THEMES,
  LEGACY_TEMPLATES,
  renderLegacyPoster,
} from '../core/legacyPosterRenderer';
import { segmentForegroundSubject } from '../core/subjectSegmentation';

interface PosterStudioViewProps {
  track: Track | null;
  availableTracks: Track[];
  lyrics: TrackLyrics | null;
  currentTime: number;
  onBack: () => void;
}

type StudioInspectorTab = 'songsAI' | 'tiltLiquid' | 'emojiStyle' | 'legacy';

const DEPTH_PRESETS: Array<{ id: DepthLayoutPresetId; label: string }> = [
  { id: 'viralFloat', label: 'Viral 3D' },
  { id: 'diagonalCascade', label: 'Diagonal' },
  { id: 'crownArc', label: 'Crown Arc' },
  { id: 'dualSide', label: 'Sisi Kiri-Kanan' },
];

const EMOJI_PALETTE = ['✨', '🔥', '🖤', '🎧', '💿', '🌙', '⚡', '🪽', '🦋', '💫', '🥀', '🎶', '👑', '💎', '🤍'];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const PosterStudioView: React.FC<PosterStudioViewProps> = ({
  track,
  availableTracks,
  lyrics,
  currentTime,
  onBack,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inspectorTab, setInspectorTab] = useState<StudioInspectorTab>('songsAI');
  const [template, setTemplate] = useState<PosterTemplateId>('depthCollage');
  const [aspect, setAspect] = useState<PosterAspectId>('9x16');
  const [cardTheme, setCardTheme] = useState<PosterThemeId>('auto');
  const [layoutPreset, setLayoutPreset] = useState<DepthLayoutPresetId>('viralFloat');

  // Photo + AI Subject Segmentation state
  const [customPhoto, setCustomPhoto] = useState<string | null>(null);
  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const [cutoutImg, setCutoutImg] = useState<HTMLImageElement | null>(null);
  const [isSegmenting, setIsSegmenting] = useState(false);
  const [segmentStatus, setSegmentStatus] = useState<string>('Unggah foto untuk efek Subjek Timbul 3D otomatis AI');
  const [subjectPopOut, setSubjectPopOut] = useState(true);
  const [revealProgress, setRevealProgress] = useState(1);

  // 1-5 Song Cards + Emoji Stickers + Direct Drag state
  const seedTracks = useMemo(() => {
    const out: Track[] = [];
    const seen = new Set<string>();
    const add = (t: Track | null | undefined) => {
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    };
    add(track);
    availableTracks.forEach(add);
    return out;
  }, [track, availableTracks]);

  const [cards, setCards] = useState<DepthCardPlacement[]>(() =>
    buildDefaultDepthPlacements(seedTracks.slice(0, 3), 'viralFloat')
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [emojis, setEmojis] = useState<PosterEmojiSticker[]>([]);
  const [artworkMap, setArtworkMap] = useState<Map<string, HTMLImageElement>>(() => new Map());
  const [watermarkImg, setWatermarkImg] = useState<HTMLImageElement | null>(null);
  const [cardIconImg, setCardIconImg] = useState<HTMLImageElement | null>(null);

  // Load real glossy Aurora brand PNG assets once on mount & release offscreen GPU caches on unmount
  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadImage(auroraWatermarkUrl), loadImage(auroraCardIconUrl)]).then(([wm, icon]) => {
      if (cancelled) return;
      if (wm) setWatermarkImg(wm);
      if (icon) setCardIconImg(icon);
    });
    return () => {
      cancelled = true;
      clearDepthPosterCaches();
    };
  }, []);

  // 3D Tilt & Liquid Glass controls
  const [liquidIntensity, setLiquidIntensity] = useState(0.8);
  const [glintIntensity, setGlintIntensity] = useState(0.88);
  const [subjectDepthShadow, setSubjectDepthShadow] = useState(0.9);
  const [bgBlur, setBgBlur] = useState(0);
  const [livePhotoPreview, setLivePhotoPreview] = useState(false);
  const [animPhase, setAnimPhase] = useState(0);

  // Song Search Picker for 1-5 cards
  const [songQuery, setSongQuery] = useState('');
  const [songSearchHits, setSongSearchHits] = useState<Track[]>([]);
  const [isSearchingSongs, setIsSearchingSongs] = useState(false);

  // Legacy template controls (preserved 100%)
  const [customTitle, setCustomTitle] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [quote, setQuote] = useState('');
  const [progressRatio, setProgressRatio] = useState(0.42);
  const [showControls, setShowControls] = useState(true);
  const [showHeart, setShowHeart] = useState(true);
  const [clipStart, setClipStart] = useState(Math.floor(currentTime));
  const [clipDuration, setClipDuration] = useState(12);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportModeActive, setExportModeActive] = useState<'mp4' | 'livePhoto' | null>(null);

  // Dragging refs
  const dragStateRef = useRef<{
    id: string;
    kind: 'card' | 'emoji';
    offsetX: number;
    offsetY: number;
  } | null>(null);

  // Ensure initial cards populate if seedTracks arrive after mount
  useEffect(() => {
    if (cards.length === 0 && seedTracks.length > 0) {
      setCards(buildDefaultDepthPlacements(seedTracks.slice(0, 3), layoutPreset));
    }
  }, [seedTracks.length]);

  // Load album covers for all selected cards + primary track
  useEffect(() => {
    let cancelled = false;
    const tracksToLoad = [...cards.map((c) => c.track), ...(track ? [track] : [])];
    const missing = tracksToLoad.filter((t) => !artworkMap.has(t.id));
    if (missing.length === 0) return;

    void Promise.all(
      missing.map(async (t) => {
        const img = await loadImage(upgradeArtworkURL(t.thumbnailURL, t.id));
        return [t.id, img] as const;
      })
    ).then((pairs) => {
      if (cancelled) return;
      setArtworkMap((prev) => {
        const next = new Map(prev);
        for (const [id, img] of pairs) {
          if (img) next.set(id, img);
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [cards, track]);

  // Revoke blob URLs on photo change/unmount
  useEffect(() => {
    return () => {
      if (customPhoto && customPhoto.startsWith('blob:')) {
        URL.revokeObjectURL(customPhoto);
      }
    };
  }, [customPhoto]);

  // Load uploaded photo & run real on-device AI foreground segmentation automatically!
  useEffect(() => {
    if (!customPhoto) {
      setPhotoImg(null);
      setCutoutImg(null);
      setIsSegmenting(false);
      setSegmentStatus('Unggah foto untuk efek Subjek Timbul 3D otomatis AI');
      return;
    }
    let cancelled = false;
    void (async () => {
      const loaded = await loadImage(customPhoto);
      if (cancelled || !loaded) return;
      setPhotoImg(loaded);
      setCutoutImg(null);
      setIsSegmenting(true);
      setRevealProgress(0);

      const seg = await segmentForegroundSubject(customPhoto, loaded, (pct, stage) => {
        if (!cancelled) setSegmentStatus(`${stage} (${pct}%)`);
      });
      if (cancelled) return;
      setCutoutImg(seg.image);
      setIsSegmenting(false);
      setSegmentStatus(
        seg.mode === 'ai-neural'
          ? 'AI Subjek Timbul aktif • Objek tengah terdeteksi otomatis'
          : 'Depth Cutout lokal aktif • Objek tengah timbul di depan kartu'
      );

      // Phase 1 -> Phase 2 smooth AI pop-out reveal animation!
      const start = performance.now();
      const stepReveal = (now: number) => {
        if (cancelled) return;
        const p = Math.min(1, (now - start) / 720);
        setRevealProgress(1 - Math.pow(1 - p, 3));
        if (p < 1) window.requestAnimationFrame(stepReveal);
      };
      window.requestAnimationFrame(stepReveal);
    })();
    return () => {
      cancelled = true;
    };
  }, [customPhoto]);

  // Live Photo 30fps preview animation loop (pauses cleanly when tab/window is hidden -> 0% idle GPU!)
  useEffect(() => {
    if (!livePhotoPreview || template !== 'depthCollage') {
      setAnimPhase(0);
      return;
    }
    let raf = 0;
    const start = performance.now();
    let lastTick = 0;
    const loop = (now: number) => {
      if (!document.hidden && now - lastTick >= 32) {
        lastTick = now;
        setAnimPhase(((now - start) % 3200) / 3200);
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [livePhotoPreview, template]);

  // Live canvas render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { W, H } = getCanvasDimensions(aspect);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }

    if (template === 'depthCollage') {
      renderDepthCollagePoster(ctx, {
        aspect,
        photoImg,
        cutoutImg,
        artworkMap,
        cards,
        emojis,
        cardTheme,
        bgBlur,
        liquidIntensity,
        glintIntensity,
        subjectDepthShadow,
        subjectPopOut,
        animPhase,
        isLiveMotion: livePhotoPreview,
        watermarkImg,
        cardIconImg,
        revealProgress,
        selectedItemId,
      });
    } else {
      const primaryTrack = cards[0]?.track || track;
      renderLegacyPoster(ctx, {
        template,
        aspect,
        cardTheme,
        track: primaryTrack,
        lyrics,
        artImg: primaryTrack ? artworkMap.get(primaryTrack.id) || null : null,
        photoImg,
        bgBlur: Math.max(4, bgBlur),
        customTitle,
        customArtist,
        quote,
        progressRatio,
        showControls,
        showHeart,
        depthCutout: subjectPopOut,
      });
    }
  }, [
    template,
    aspect,
    photoImg,
    cutoutImg,
    artworkMap,
    cards,
    emojis,
    cardTheme,
    bgBlur,
    liquidIntensity,
    glintIntensity,
    subjectDepthShadow,
    subjectPopOut,
    animPhase,
    livePhotoPreview,
    watermarkImg,
    cardIconImg,
    revealProgress,
    selectedItemId,
    track,
    lyrics,
    customTitle,
    customArtist,
    quote,
    progressRatio,
    showControls,
    showHeart,
  ]);

  // Song search for picking 1-5 songs
  useEffect(() => {
    const q = songQuery.trim();
    if (!q) {
      setSongSearchHits([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      if (!window.auroraAPI) {
        setSongSearchHits(
          seedTracks.filter(
            (t) =>
              t.title.toLowerCase().includes(q.toLowerCase()) ||
              t.artist.toLowerCase().includes(q.toLowerCase())
          )
        );
        return;
      }
      setIsSearchingSongs(true);
      try {
        const res = await window.auroraAPI.yt.search(q, 'songs');
        setSongSearchHits(res.tracks.slice(0, 8));
      } catch {
        setSongSearchHits([]);
      } finally {
        setIsSearchingSongs(false);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [songQuery, seedTracks]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) {
      setExportStatus('Ukuran foto maksimal 24 MB.');
      return;
    }
    setCustomPhoto(URL.createObjectURL(file));
    setTemplate('depthCollage');
  };

  const applyLayoutPreset = (preset: DepthLayoutPresetId, nextTracks?: Track[]) => {
    setLayoutPreset(preset);
    const list = nextTracks ?? cards.map((c) => c.track);
    setCards(buildDefaultDepthPlacements(list, preset));
  };

  const handleToggleSongInCollage = (t: Track) => {
    const exists = cards.some((c) => c.track.id === t.id);
    if (exists) {
      if (cards.length <= 1) return; // Always keep 1..5 songs
      const remaining = cards.filter((c) => c.track.id !== t.id).map((c) => c.track);
      applyLayoutPreset(layoutPreset, remaining);
      return;
    }
    if (cards.length >= 5) {
      setExportStatus('Maksimal 5 lagu dalam 1 poster kolase 3D.');
      return;
    }
    const nextTracks = [...cards.map((c) => c.track), t];
    applyLayoutPreset(layoutPreset, nextTracks);
  };

  const handleAddEmoji = (emoji: string) => {
    const sticker: PosterEmojiSticker = {
      id: `em_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      emoji,
      x: 0.35 + (emojis.length % 3) * 0.16,
      y: 0.25 + (emojis.length % 2) * 0.24,
      scale: 1.0,
      rotation: ((emojis.length % 3) - 1) * 10,
      inFrontOfSubject: true,
    };
    setEmojis((prev) => [...prev, sticker]);
    setSelectedItemId(sticker.id);
    setTemplate('depthCollage');
  };

  // Interactive Canvas Dragging (cards & emoji stickers)
  const getNormalizedCanvasPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      nx: Math.max(0.04, Math.min(0.96, (e.clientX - rect.left) / Math.max(1, rect.width))),
      ny: Math.max(0.04, Math.min(0.96, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (template !== 'depthCollage') return;
    const { nx, ny } = getNormalizedCanvasPos(e);

    // Hit-test emoji stickers first (top layer)
    for (let i = emojis.length - 1; i >= 0; i--) {
      const em = emojis[i];
      if (Math.hypot(nx - em.x, ny - em.y) < 0.08 * em.scale) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setSelectedItemId(em.id);
        dragStateRef.current = { id: em.id, kind: 'emoji', offsetX: nx - em.x, offsetY: ny - em.y };
        return;
      }
    }

    // Hit-test floating 3D song cards
    for (let i = cards.length - 1; i >= 0; i--) {
      const c = cards[i];
      if (Math.abs(nx - c.x) < 0.19 * c.scale && Math.abs(ny - c.y) < 0.18 * c.scale) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setSelectedItemId(c.id);
        dragStateRef.current = { id: c.id, kind: 'card', offsetX: nx - c.x, offsetY: ny - c.y };
        return;
      }
    }
    setSelectedItemId(null);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const { nx, ny } = getNormalizedCanvasPos(e);
    const nextX = Math.max(0.06, Math.min(0.94, nx - drag.offsetX));
    const nextY = Math.max(0.06, Math.min(0.94, ny - drag.offsetY));

    if (drag.kind === 'card') {
      setCards((prev) => prev.map((c) => (c.id === drag.id ? { ...c, x: nextX, y: nextY } : c)));
    } else {
      setEmojis((prev) => prev.map((em) => (em.id === drag.id ? { ...em, x: nextX, y: nextY } : em)));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const selectedCard = useMemo(
    () => cards.find((c) => c.id === selectedItemId) || null,
    [cards, selectedItemId]
  );
  const selectedEmoji = useMemo(
    () => emojis.find((em) => em.id === selectedItemId) || null,
    [emojis, selectedItemId]
  );

  const updateSelectedOrAllCards = (patch: Partial<DepthCardPlacement>) => {
    setCards((prev) =>
      prev.map((c) => (!selectedCard || c.id === selectedCard.id ? { ...c, ...patch } : c))
    );
  };

  // Render clean export canvas without selection dashed outline
  const renderCleanExportCanvas = (
    phase = 0,
    reuseCanvas?: HTMLCanvasElement,
    isLive = false
  ): HTMLCanvasElement => {
    const { W, H } = getCanvasDimensions(aspect);
    const off = reuseCanvas ?? document.createElement('canvas');
    if (off.width !== W) off.width = W;
    if (off.height !== H) off.height = H;
    const ctx = off.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');
    ctx.clearRect(0, 0, W, H);
    if (template === 'depthCollage') {
      renderDepthCollagePoster(ctx, {
        aspect,
        photoImg,
        cutoutImg,
        artworkMap,
        cards,
        emojis,
        cardTheme,
        bgBlur,
        liquidIntensity,
        glintIntensity,
        subjectDepthShadow,
        subjectPopOut,
        animPhase: phase,
        isLiveMotion: isLive,
        watermarkImg,
        cardIconImg,
        revealProgress: 1,
        selectedItemId: null,
      });
    } else {
      const primaryTrack = cards[0]?.track || track;
      renderLegacyPoster(ctx, {
        template,
        aspect,
        cardTheme,
        track: primaryTrack,
        lyrics,
        artImg: primaryTrack ? artworkMap.get(primaryTrack.id) || null : null,
        photoImg,
        bgBlur: Math.max(4, bgBlur),
        customTitle,
        customArtist,
        quote,
        progressRatio,
        showControls,
        showHeart,
        depthCutout: subjectPopOut,
      });
    }
    return off;
  };

  const handleSavePNG = async () => {
    try {
      const cleanCanvas = renderCleanExportCanvas(0, undefined, false);
      const dataUrl = cleanCanvas.toDataURL('image/png');
      const primaryTitle = cards[0]?.track.title || track?.title || 'Poster';
      const filename = `Aurora-3D-${primaryTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}-${template}`;
      if (window.auroraAPI) {
        const res = await window.auroraAPI.poster.savePNG(dataUrl, filename);
        if (res.saved) setExportStatus(`PNG HD tersimpan ke: ${res.filePath}`);
        else if (res.error) setExportStatus(`Gagal menyimpan PNG: ${res.error}`);
      } else {
        const link = document.createElement('a');
        link.download = `${filename}.png`;
        link.href = dataUrl;
        link.click();
        setExportStatus('PNG HD berhasil diunduh.');
      }
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Gagal menyimpan poster PNG.');
    }
  };

  const captureLiveMotionFrames = async (
    labelPrefix: string
  ): Promise<{ frames: string[]; keyFrameDataUrl: string; fps: number }> => {
    const fps = 24;
    const totalFrames = 72; // Smooth 3.0s seamless cyclic loop
    const frames: string[] = [];
    const reusableCanvas = document.createElement('canvas');
    for (let i = 0; i < totalFrames; i++) {
      const phase = i / totalFrames;
      const frameCanvas = renderCleanExportCanvas(phase, reusableCanvas, true);
      frames.push(frameCanvas.toDataURL('image/jpeg', 0.92));
      if (i % 12 === 0) {
        setExportStatus(`${labelPrefix} (${Math.round(((i + 1) / totalFrames) * 100)}%)...`);
        await new Promise((r) => window.setTimeout(r, 0));
      }
    }
    const keyFrameDataUrl = renderCleanExportCanvas(0, reusableCanvas, false).toDataURL('image/jpeg', 0.95);
    return { frames, keyFrameDataUrl, fps };
  };

  const handleExportLiveMotion = async () => {
    if (!window.auroraAPI) {
      setExportStatus('Ekspor Video 3D (MP4) tersedia di aplikasi desktop Aurora.');
      return;
    }
    setIsExporting(true);
    setExportModeActive('mp4');
    try {
      const primaryTrack = cards[0]?.track || track;
      if (template === 'depthCollage') {
        setExportStatus('Merender 72 frame Video 3D + Kilau Kaca Transparan...');
        const { frames, fps } = await captureLiveMotionFrames('Merender Video 3D');
        setExportStatus('Mengemas Video 3D (MP4) + Audio (FFmpeg)...');
        const res = await window.auroraAPI.poster.exportLiveMotionMP4({
          frames,
          fps,
          trackId: primaryTrack?.id,
          trackTitle: primaryTrack?.title || 'Aurora_LivePhoto',
          clipStartSeconds: clipStart,
        });
        if (res.saved) setExportStatus(`Video 3D (MP4) berhasil disimpan: ${res.filePath}`);
        else if (res.error) setExportStatus(`Gagal ekspor Video 3D: ${res.error}`);
        else setExportStatus('Ekspor dibatalkan.');
      } else if (primaryTrack) {
        setExportStatus('Merender Video 1080p MP4 + Musik (FFmpeg)...');
        const res = await window.auroraAPI.poster.exportMP4({
          pngDataUrl: renderCleanExportCanvas(0).toDataURL('image/png'),
          trackId: primaryTrack.id,
          trackTitle: customTitle.trim() || primaryTrack.title,
          clipStartSeconds: clipStart,
          clipDurationSeconds: clipDuration,
          aspect,
        });
        if (res.saved) setExportStatus(`Video MP4 + Musik tersimpan: ${res.filePath}`);
        else if (res.error) setExportStatus(`Gagal ekspor MP4: ${res.error}`);
        else setExportStatus('Ekspor dibatalkan.');
      }
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Gagal mengekspor Video 3D.');
    } finally {
      setIsExporting(false);
      setExportModeActive(null);
    }
  };

  const handleExportLivePhotoBundle = async () => {
    if (!window.auroraAPI?.poster.exportLivePhotoBundle) {
      setExportStatus('Ekspor Paket Live Photo (.jpg + .mov) tersedia di aplikasi desktop Aurora.');
      return;
    }
    setIsExporting(true);
    setExportModeActive('livePhoto');
    try {
      const primaryTrack = cards[0]?.track || track;
      setExportStatus('Merender 72 frame Paket Live Photo (.jpg + .mov)...');
      const { frames, keyFrameDataUrl, fps } = await captureLiveMotionFrames('Merender Live Photo');
      setExportStatus('Menyusun paket Live Photo (.jpg + .mov) dengan metadata Apple/Android...');
      const res = await window.auroraAPI.poster.exportLivePhotoBundle({
        frames,
        keyFrameDataUrl,
        fps,
        trackId: primaryTrack?.id,
        trackTitle: primaryTrack?.title || 'Aurora',
        clipStartSeconds: clipStart,
      });
      if (res.saved) {
        setExportStatus(`Paket Live Photo (.jpg + .mov) tersimpan di folder: ${res.filePath}`);
      } else if (res.error) {
        setExportStatus(`Gagal ekspor Live Photo: ${res.error}`);
      } else {
        setExportStatus('Ekspor Live Photo dibatalkan.');
      }
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Gagal mengekspor Paket Live Photo.');
    } finally {
      setIsExporting(false);
      setExportModeActive(null);
    }
  };

  const quickPickCandidates = useMemo(() => {
    const base = songQuery.trim() ? songSearchHits : seedTracks;
    return base.slice(0, 10);
  }, [songQuery, songSearchHits, seedTracks]);

  const refCard = selectedCard || cards[0];

  return (
    <div className="px-7 py-5 space-y-4 pb-12 max-w-[1160px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="aurora-press inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#15161c] hover:bg-[#1e2028] border border-white/[0.08] text-[12.5px] font-semibold text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kamu</span>
          </button>
          <div>
            <h1 className="font-display text-[24px] font-bold tracking-[-0.025em] text-white leading-tight">
              Poster 3D &amp; Story Studio
            </h1>
            <p className="text-[12px] text-white/50">
              AI Subjek Timbul • 1–5 Kartu Lagu 3D Liquid Glass • Emoji • Live Photo Motion
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTemplate('depthCollage')}
            className={`aurora-press px-3.5 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border ${
              template === 'depthCollage'
                ? 'bg-white text-black border-white'
                : 'bg-[#15161c] text-white/75 border-white/[0.08] hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Depth 3D AI</span>
          </button>
          <span className="text-[11.5px] font-mono-num text-white/45">
            1080×{aspect === '9x16' ? '1920' : aspect === '4x5' ? '1350' : '1080'}
          </span>
        </div>
      </div>

      {/* Main 2-Column Interactive Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start">
        {/* LEFT: Interactive Drag-and-Drop 3D Canvas Preview */}
        <div className="flex flex-col items-center gap-3 p-4 rounded-[20px] ios-card">
          <div className="relative w-full max-w-[300px]">
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="w-full rounded-[16px] border border-white/[0.10] bg-black cursor-grab active:cursor-grabbing shadow-[0_18px_46px_rgba(0,0,0,0.55)]"
              style={{
                aspectRatio: aspect === '9x16' ? '9 / 16' : aspect === '4x5' ? '4 / 5' : '1 / 1',
              }}
            />
            {isSegmenting && (
              <div className="absolute inset-0 rounded-[16px] bg-black/55 backdrop-blur-sm flex flex-col items-center justify-center gap-2 p-4 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#4CC9F0]" />
                <div className="text-[12.5px] font-semibold text-white">{segmentStatus}</div>
              </div>
            )}
          </div>

          <div className="w-full flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-white/55 truncate">
              {template === 'depthCollage'
                ? 'Geser kartu atau emoji langsung di kanvas'
                : 'Mode Template Klasik'}
            </span>
            {template === 'depthCollage' && (
              <button
                type="button"
                onClick={() => setLivePhotoPreview((v) => !v)}
                className={`aurora-press shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border ${
                  livePhotoPreview
                    ? 'bg-[#4CC9F0] text-black border-[#4CC9F0]'
                    : 'bg-[#1e2028] text-white/80 border-white/[0.08] hover:text-white'
                }`}
              >
                {livePhotoPreview ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>Live</span>
              </button>
            )}
          </div>

          <div className="w-full px-3 py-2 rounded-[12px] bg-[#1e2028] border border-white/[0.07] text-[11.5px] text-white/75 flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-[#4CC9F0] shrink-0" />
            <span className="truncate">{segmentStatus}</span>
          </div>
        </div>

        {/* RIGHT: Clean Tabbed Studio Controls */}
        <div className="space-y-4 p-4 rounded-[20px] ios-card">
          {/* Inspector Switcher Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[#1e2028] border border-white/[0.06]">
            {(
              [
                { id: 'songsAI', label: 'Foto & Lagu (1-5)', icon: <Sparkles className="w-3.5 h-3.5" /> },
                { id: 'tiltLiquid', label: '3D & Liquid', icon: <Sliders className="w-3.5 h-3.5" /> },
                { id: 'emojiStyle', label: 'Emoji & Rasio', icon: <Smile className="w-3.5 h-3.5" /> },
                { id: 'legacy', label: '12 Template', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
              ] as Array<{ id: StudioInspectorTab; label: string; icon: React.ReactNode }>
            ).map((t) => {
              const active = inspectorTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`aurora-press py-1.5 px-2 rounded-full text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    active ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {t.icon}
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: Foto Upload + AI Subject Pop-Out + 1-5 Songs Picker + Smart Layouts */}
          {inspectorTab === 'songsAI' && (
            <div className="space-y-4">
              {/* Upload Photo & AI Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="aurora-press flex-1 min-w-[180px] py-2.5 px-4 rounded-[12px] bg-white hover:bg-white/90 text-black text-[12.5px] font-bold flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{customPhoto ? 'Ganti Foto Subjek' : 'Unggah Foto (AI Auto Timbul)'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>

                <button
                  type="button"
                  onClick={() => setSubjectPopOut((v) => !v)}
                  className={`aurora-press py-2.5 px-3.5 rounded-[12px] text-[12px] font-semibold border ${
                    subjectPopOut
                      ? 'bg-[#4CC9F0]/15 text-[#4CC9F0] border-[#4CC9F0]/40'
                      : 'bg-[#1e2028] text-white/65 border-white/[0.08]'
                  }`}
                >
                  Subjek Timbul AI: {subjectPopOut ? 'ON' : 'OFF'}
                </button>

                {customPhoto && (
                  <button
                    type="button"
                    onClick={() => setCustomPhoto(null)}
                    className="aurora-press py-2.5 px-3 rounded-[12px] bg-[#1e2028] text-[12px] text-white/70 hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>

              {/* 4 Smart 1-5 Card Layouts */}
              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold text-white/60">
                  Tata Letak 3D Otomatis ({cards.length}/5 Lagu)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {DEPTH_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setTemplate('depthCollage');
                        applyLayoutPreset(p.id);
                      }}
                      className={`aurora-press py-2 px-2.5 rounded-[10px] text-[12px] font-semibold ${
                        layoutPreset === p.id && template === 'depthCollage'
                          ? 'bg-white text-black'
                          : 'bg-[#1e2028] text-white/75 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Selected 1-5 Song Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-white/60">
                    Lagu Terpilih (1–5 Kartu) — Klik untuk atur 3D individual
                  </span>
                  {selectedCard && (
                    <button
                      type="button"
                      onClick={() => setSelectedItemId(null)}
                      className="text-[11px] text-[#4CC9F0] hover:underline"
                    >
                      Atur semua kartu
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cards.map((c, idx) => {
                    const isSel = selectedItemId === c.id;
                    return (
                      <div
                        key={c.id}
                        className={`inline-flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-full border text-[12px] ${
                          isSel
                            ? 'bg-[#4CC9F0]/20 border-[#4CC9F0] text-white'
                            : 'bg-[#1e2028] border-white/[0.08] text-white/85'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedItemId(isSel ? null : c.id)}
                          className="inline-flex items-center gap-1.5 text-left"
                        >
                          <img
                            src={upgradeArtworkURL(c.track.thumbnailURL, c.track.id)}
                            alt=""
                            className="w-5 h-5 rounded-full object-cover"
                          />
                          <span className="font-semibold max-w-[118px] truncate">
                            {idx + 1}. {c.track.title}
                          </span>
                        </button>
                        {cards.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleToggleSongInCollage(c.track)}
                            className="text-white/45 hover:text-[#FA2D55]"
                            aria-label={`Hapus ${c.track.title}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Search & Add More Songs (up to 5) */}
              <div className="space-y-2 p-3 rounded-[14px] bg-[#1e2028]">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-white/45 absolute left-3" />
                  <input
                    type="text"
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder="Cari lagu YouTube Music untuk ditambahkan (maks. 5 lagu)..."
                    className="w-full h-8 pl-8 pr-3 rounded-full bg-[#15161c] border border-white/[0.08] text-[12px] text-white placeholder:text-white/40 outline-none"
                  />
                  {isSearchingSongs && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4CC9F0] absolute right-3" />}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[168px] overflow-y-auto pr-1">
                  {quickPickCandidates.map((cand) => {
                    const added = cards.some((c) => c.track.id === cand.id);
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => handleToggleSongInCollage(cand)}
                        className={`aurora-press flex items-center gap-2 p-1.5 rounded-[10px] text-left border transition-colors ${
                          added
                            ? 'bg-white/[0.12] border-white/25'
                            : 'bg-[#15161c] border-transparent hover:bg-white/[0.06]'
                        }`}
                      >
                        <img
                          src={upgradeArtworkURL(cand.thumbnailURL, cand.id)}
                          alt=""
                          className="w-8 h-8 rounded-[6px] object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-semibold text-white truncate">{cand.title}</div>
                          <div className="text-[11px] text-white/50 truncate">{cand.artist}</div>
                        </div>
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            added ? 'bg-[#4BE3AC] text-black' : 'bg-white/10 text-white'
                          }`}
                        >
                          {added ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 3D Tilt X/Y/Z, Scale, Liquid Glass, Corner Glint & Subject Shadow */}
          {inspectorTab === 'tiltLiquid' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-white/75">
                  Target Pengaturan:{' '}
                  <strong className="text-[#4CC9F0]">
                    {selectedCard ? `Kartu "${selectedCard.track.title.slice(0, 20)}"` : 'Semua Kartu'}
                  </strong>
                </span>
                {selectedCard && (
                  <button
                    type="button"
                    onClick={() => setSelectedItemId(null)}
                    className="text-white/55 hover:text-white underline"
                  >
                    Pilih Semua
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-[14px] bg-[#1e2028]">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Kemiringan 3D (Tilt Y)</span>
                    <span className="font-mono-num text-white">{Math.round(refCard?.tiltY ?? 0)}°</span>
                  </div>
                  <input
                    type="range"
                    min={-28}
                    max={28}
                    value={Math.round(refCard?.tiltY ?? 0)}
                    onChange={(e) => updateSelectedOrAllCards({ tiltY: parseInt(e.target.value, 10) })}
                    className="aurora-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Kemiringan Atas/Bawah (Tilt X)</span>
                    <span className="font-mono-num text-white">{Math.round(refCard?.tiltX ?? 0)}°</span>
                  </div>
                  <input
                    type="range"
                    min={-24}
                    max={24}
                    value={Math.round(refCard?.tiltX ?? 0)}
                    onChange={(e) => updateSelectedOrAllCards({ tiltX: parseInt(e.target.value, 10) })}
                    className="aurora-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Rotasi Kartu (Z)</span>
                    <span className="font-mono-num text-white">{Math.round(refCard?.rotateZ ?? 0)}°</span>
                  </div>
                  <input
                    type="range"
                    min={-24}
                    max={24}
                    value={Math.round(refCard?.rotateZ ?? 0)}
                    onChange={(e) => updateSelectedOrAllCards({ rotateZ: parseInt(e.target.value, 10) })}
                    className="aurora-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Ukuran Kartu</span>
                    <span className="font-mono-num text-white">{Math.round((refCard?.scale ?? 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={65}
                    max={130}
                    value={Math.round((refCard?.scale ?? 1) * 100)}
                    onChange={(e) => updateSelectedOrAllCards({ scale: parseInt(e.target.value, 10) / 100 })}
                    className="aurora-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Intensitas Liquid Glass</span>
                    <span className="font-mono-num text-white">{Math.round(liquidIntensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={Math.round(liquidIntensity * 100)}
                    onChange={(e) => setLiquidIntensity(parseInt(e.target.value, 10) / 100)}
                    className="aurora-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Kilau Glint Sudut</span>
                    <span className="font-mono-num text-white">{Math.round(glintIntensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(glintIntensity * 100)}
                    onChange={(e) => setGlintIntensity(parseInt(e.target.value, 10) / 100)}
                    className="aurora-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Bayangan Timbul Subjek</span>
                    <span className="font-mono-num text-white">{Math.round(subjectDepthShadow * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(subjectDepthShadow * 100)}
                    onChange={(e) => setSubjectDepthShadow(parseInt(e.target.value, 10) / 100)}
                    className="aurora-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11.5px] text-white/65">
                    <span>Blur Foto Latar</span>
                    <span className="font-mono-num text-white">{bgBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={36}
                    value={bgBlur}
                    onChange={(e) => setBgBlur(parseInt(e.target.value, 10))}
                    className="aurora-slider w-full"
                  />
                </div>
              </div>

              {/* Card Tint Swatches */}
              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold text-white/60">Warna Kaca Kartu</div>
                <div className="flex flex-wrap gap-1.5">
                  {CARD_THEMES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCardTheme(c.id)}
                      className={`aurora-press px-3 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 ${
                        cardTheme === c.id ? 'bg-white text-black' : 'bg-[#1e2028] text-white/75 hover:text-white'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/25"
                        style={{ background: c.swatch }}
                      />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Emoji Stickers + Aspect Ratio + Watermark */}
          {inspectorTab === 'emojiStyle' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-white/60">
                  Tambah Stiker Emoji (Bisa digeser bebas di kanvas)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EMOJI_PALETTE.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleAddEmoji(em)}
                      className="aurora-press w-10 h-10 rounded-[12px] bg-[#1e2028] hover:bg-white/[0.14] text-[20px] flex items-center justify-center"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              {selectedEmoji && (
                <div className="p-3.5 rounded-[14px] bg-[#1e2028] space-y-3 border border-[#4CC9F0]/35">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold text-white">
                      Edit Stiker {selectedEmoji.emoji}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmojis((prev) => prev.filter((x) => x.id !== selectedEmoji.id));
                        setSelectedItemId(null);
                      }}
                      className="text-[11.5px] text-[#FA2D55] inline-flex items-center gap-1 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-white/60">
                        <span>Ukuran</span>
                        <span>{Math.round(selectedEmoji.scale * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={220}
                        value={Math.round(selectedEmoji.scale * 100)}
                        onChange={(e) =>
                          setEmojis((prev) =>
                            prev.map((x) =>
                              x.id === selectedEmoji.id ? { ...x, scale: parseInt(e.target.value, 10) / 100 } : x
                            )
                          )
                        }
                        className="aurora-slider w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-white/60">
                        <span>Rotasi</span>
                        <span>{selectedEmoji.rotation}°</span>
                      </div>
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        value={selectedEmoji.rotation}
                        onChange={(e) =>
                          setEmojis((prev) =>
                            prev.map((x) =>
                              x.id === selectedEmoji.id ? { ...x, rotation: parseInt(e.target.value, 10) } : x
                            )
                          )
                        }
                        className="aurora-slider w-full"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEmojis((prev) =>
                        prev.map((x) =>
                          x.id === selectedEmoji.id ? { ...x, inFrontOfSubject: !x.inFrontOfSubject } : x
                        )
                      )
                    }
                    className="aurora-press px-3 py-1.5 rounded-full bg-[#15161c] border border-white/[0.10] text-[11.5px] font-semibold text-white"
                  >
                    Posisi Layer: {selectedEmoji.inFrontOfSubject ? 'Di Depan Subjek' : 'Di Belakang Subjek'}
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold text-white/60">Rasio Poster</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['9x16', '4x5', '1x1'] as PosterAspectId[]).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAspect(a)}
                      className={`aurora-press px-3.5 py-1.5 rounded-full text-[12px] font-semibold ${
                        aspect === a ? 'bg-white text-black' : 'bg-[#1e2028] text-white/75 hover:text-white'
                      }`}
                    >
                      {a === '9x16' ? '9:16 Story' : a === '4x5' ? '4:5 Feed' : '1:1 Square'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: All 12 Preserved Legacy Templates */}
          {inspectorTab === 'legacy' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {LEGACY_TEMPLATES.map((t) => {
                  const active = template === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplate(t.id)}
                      className={`aurora-press px-2.5 py-2 rounded-[11px] text-left transition-colors ${
                        active
                          ? 'bg-white text-black'
                          : 'bg-[#1e2028] text-white/80 hover:bg-white/[0.12] hover:text-white'
                      }`}
                    >
                      <div className="text-[12px] font-bold leading-tight truncate">{t.label}</div>
                      <div className={`text-[10px] mt-0.5 ${active ? 'text-black/60' : 'text-white/45'}`}>
                        {t.tag}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={track?.title || 'Judul kustom'}
                  className="h-9 px-3 rounded-[10px] bg-[#1e2028] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none"
                />
                <input
                  type="text"
                  value={customArtist}
                  onChange={(e) => setCustomArtist(e.target.value)}
                  placeholder={track?.artist || 'Artis kustom'}
                  className="h-9 px-3 rounded-[10px] bg-[#1e2028] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none"
                />
                <input
                  type="text"
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder="Kutipan lirik (opsional)"
                  className="h-9 px-3 rounded-[10px] bg-[#1e2028] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['Kontrol Player', showControls, setShowControls],
                    ['Ikon Hati', showHeart, setShowHeart],
                  ] as Array<[string, boolean, React.Dispatch<React.SetStateAction<boolean>>]>
                ).map(([label, enabled, setter]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setter((v) => !v)}
                    className={`aurora-press px-3 py-1 rounded-full text-[11.5px] font-semibold border ${
                      enabled
                        ? 'bg-white text-black border-white'
                        : 'bg-[#1e2028] text-white/65 border-white/[0.08]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <div className="flex-1 min-w-[140px] flex items-center gap-2 px-3 py-1 rounded-full bg-[#1e2028]">
                  <span className="text-[11px] text-white/60">Progres</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={Math.round(progressRatio * 100)}
                    onChange={(e) => setProgressRatio(parseInt(e.target.value, 10) / 100)}
                    className="aurora-slider flex-1"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Audio Clip Start + Export Bar (PNG HD + Live Photo Motion MP4) */}
          <div className="pt-2 border-t border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-4 text-[11.5px] text-white/60">
              <span>Potongan Audio Live Motion (mulai {formatDuration(clipStart)})</span>
              <input
                type="range"
                min={0}
                max={Math.max(10, Math.floor((cards[0]?.track.durationSeconds || 180) - 10))}
                value={clipStart}
                onChange={(e) => setClipStart(parseInt(e.target.value, 10))}
                className="aurora-slider w-40"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleSavePNG()}
                className="aurora-press py-2.5 px-4 rounded-full bg-[#1e2028] hover:bg-white/[0.14] text-[13px] font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <Download className="w-4 h-4 text-white/80" />
                <span>Simpan PNG 1080p</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExportLiveMotion()}
                className="aurora-press py-2.5 px-4 rounded-full bg-white hover:bg-white/90 text-black text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                {isExporting && exportModeActive === 'mp4' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Film className="w-4 h-4" />
                )}
                <span>
                  {template === 'depthCollage' ? 'Ekspor Video 3D (MP4)' : 'Ekspor Video MP4 + Musik'}
                </span>
              </button>
            </div>

            {template === 'depthCollage' && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportLivePhotoBundle()}
                  className="aurora-press w-full py-2.5 px-4 rounded-full bg-[#4CC9F0]/15 hover:bg-[#4CC9F0]/25 border border-[#4CC9F0]/35 text-[13px] font-semibold text-[#6bdcff] flex items-center justify-center gap-2 disabled:opacity-45"
                >
                  {isExporting && exportModeActive === 'livePhoto' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Smartphone className="w-4 h-4" />
                  )}
                  <span>Ekspor Live Photo (HP iOS/Android)</span>
                </button>

                <div className="p-2.5 rounded-[12px] bg-[#15161c] border border-white/[0.08] text-[11.5px] text-white/65 leading-relaxed flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 text-[#4CC9F0] mt-0.5" />
                  <span>
                    Paket Live Photo (.jpg + .mov) dirancang untuk diputar interaktif di galeri HP (iOS &amp; Android). Untuk pemutaran langsung di Windows, gunakan ekspor Video 3D (MP4).
                  </span>
                </div>
              </div>
            )}

            {exportStatus && (
              <div className="p-2.5 rounded-[12px] bg-[#1e2028] border border-white/[0.08] text-[12px] text-white/85 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#4BE3AC]" />
                <span className="break-all">{exportStatus}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
