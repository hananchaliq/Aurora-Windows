import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, CheckCircle2 } from 'lucide-react';
import type { SpotifyPreviewResult, Track } from '../types/music';
import {
  AURORA_SPRINGS,
  TactileBounceButton,
  TactileGlassButton,
} from '../components/AuroraMotion';

interface SpotifyImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (title: string, tracks: Track[]) => void;
}

export const SpotifyImportModal: React.FC<SpotifyImportModalProps> = ({
  open,
  onClose,
  onImported,
}) => {
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState<SpotifyPreviewResult | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const reqGenRef = useRef(0);
  const isOpenRef = useRef(open);
  isOpenRef.current = open;

  useEffect(() => {
    if (!open) {
      reqGenRef.current += 1;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsLoading(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      reqGenRef.current += 1;
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handlePreview = async () => {
    if (!url.trim()) return;
    if (!window.auroraAPI) {
      setStatus('Fitur impor Spotify membutuhkan aplikasi desktop Aurora.');
      return;
    }
    const gen = ++reqGenRef.current;
    setIsLoading(true);
    setStatus(null);
    try {
      const res = await window.auroraAPI.spotify.preview(url.trim());
      if (gen !== reqGenRef.current || !isOpenRef.current) return;
      setPreview(res);
      setStatus(`Ditemukan ${res.seeds.length} lagu di "${res.title}".`);
    } catch (err) {
      if (gen !== reqGenRef.current || !isOpenRef.current) return;
      setStatus(err instanceof Error ? err.message : 'Gagal membaca tautan Spotify.');
    } finally {
      if (gen === reqGenRef.current && isOpenRef.current) setIsLoading(false);
    }
  };

  const handleImportNow = async () => {
    if (!preview || !window.auroraAPI) return;
    const gen = ++reqGenRef.current;
    setIsLoading(true);
    setStatus(`Mencocokkan ${preview.seeds.length} lagu ke YouTube Music...`);
    try {
      const matched = await window.auroraAPI.spotify.match(preview.seeds);
      if (gen !== reqGenRef.current || !isOpenRef.current) return;
      onImported(preview.title, matched);
      setStatus(`Berhasil mengimpor ${matched.length} lagu.`);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = window.setTimeout(() => {
        if (gen !== reqGenRef.current || !isOpenRef.current) return;
        setPreview(null);
        setUrl('');
        onClose();
      }, 800);
    } catch (err) {
      if (gen !== reqGenRef.current || !isOpenRef.current) return;
      setStatus(err instanceof Error ? err.message : 'Gagal mencocokkan lagu.');
    } finally {
      if (gen === reqGenRef.current && isOpenRef.current) setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Impor Playlist Spotify"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={AURORA_SPRINGS.glass}
            className="w-full max-w-lg rounded-[20px] bg-[#18191e] border border-white/[0.10] p-5 space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center justify-between">
              <div className="text-[16px] font-bold text-white">Impor Playlist Spotify</div>
              <TactileBounceButton
                onClick={onClose}
                className="w-8 h-8 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition-colors"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </TactileBounceButton>
            </div>

            <p className="text-[12.5px] text-white/60 leading-relaxed">
              Tempel tautan playlist atau album publik Spotify (`https://open.spotify.com/playlist/...`).
            </p>

            <div className="flex gap-2">
              <input
                type="url"
                aria-label="Tautan playlist atau album Spotify"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://open.spotify.com/playlist/..."
                className="flex-1 h-10 px-3.5 rounded-full bg-[#0c0d12] border border-white/[0.10] text-[13px] text-white placeholder:text-white/35 outline-none"
              />
              <TactileGlassButton
                pressedScale={0.94}
                hoverLift={0}
                disabled={isLoading || !url.trim()}
                onClick={() => void handlePreview()}
                className="px-4 rounded-full bg-white text-black text-[12.5px] font-semibold disabled:opacity-45"
              >
                Pratinjau
              </TactileGlassButton>
            </div>

            {status && (
              <div className="p-3 rounded-[12px] bg-[#0c0d12] border border-white/[0.08] text-[12.5px] text-white/85 flex items-center gap-2">
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#6bdcff]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#47ebad]" />
                )}
                <span>{status}</span>
              </div>
            )}

            {preview && (
              <div className="space-y-3">
                <div className="max-h-48 overflow-y-auto rounded-[12px] bg-[#0c0d12] border border-white/[0.08] p-3 space-y-1.5">
                  {preview.seeds.slice(0, 25).map((s, i) => (
                    <div key={i} className="text-[12.5px] flex justify-between gap-2 text-white/85">
                      <span className="truncate font-medium">{s.title}</span>
                      <span className="text-white/45 truncate shrink-0 max-w-[160px]">{s.artist}</span>
                    </div>
                  ))}
                </div>
                <TactileGlassButton
                  pressedScale={0.96}
                  hoverLift={-1}
                  disabled={isLoading}
                  onClick={() => void handleImportNow()}
                  className="w-full py-2.5 rounded-full bg-white text-black text-[13px] font-bold"
                >
                  Impor {preview.seeds.length} Lagu
                </TactileGlassButton>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
