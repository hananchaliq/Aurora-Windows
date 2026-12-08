import React, { useEffect, useRef, useState } from 'react';
import { X, Loader2, CheckCircle2 } from 'lucide-react';
import type { SpotifyPreviewResult, Track } from '../types/music';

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

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const handlePreview = async () => {
    if (!url.trim()) return;
    if (!window.auroraAPI) {
      setStatus('Fitur impor Spotify membutuhkan aplikasi desktop Aurora.');
      return;
    }
    setIsLoading(true);
    setStatus(null);
    try {
      const res = await window.auroraAPI.spotify.preview(url.trim());
      setPreview(res);
      setStatus(`Ditemukan ${res.seeds.length} lagu di "${res.title}".`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Gagal membaca tautan Spotify.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImportNow = async () => {
    if (!preview || !window.auroraAPI) return;
    setIsLoading(true);
    setStatus(`Mencocokkan ${preview.seeds.length} lagu ke YouTube Music...`);
    try {
      const matched = await window.auroraAPI.spotify.match(preview.seeds);
      onImported(preview.title, matched);
      setStatus(`Berhasil mengimpor ${matched.length} lagu.`);
      closeTimerRef.current = window.setTimeout(() => {
        setPreview(null);
        setUrl('');
        onClose();
      }, 800);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Gagal mencocokkan lagu.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-[20px] bg-[#18191e] border border-white/[0.10] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-[16px] font-bold text-white">Impor Playlist Spotify</div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12.5px] text-white/60 leading-relaxed">
          Tempel tautan playlist atau album publik Spotify (`https://open.spotify.com/playlist/...`).
        </p>

        <div className="flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://open.spotify.com/playlist/..."
            className="flex-1 h-10 px-3.5 rounded-full bg-[#0c0d12] border border-white/[0.10] text-[13px] text-white placeholder:text-white/35 outline-none"
          />
          <button
            type="button"
            disabled={isLoading || !url.trim()}
            onClick={() => void handlePreview()}
            className="aurora-press px-4 rounded-full bg-white text-black text-[12.5px] font-semibold disabled:opacity-45"
          >
            Pratinjau
          </button>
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
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleImportNow()}
              className="aurora-press w-full py-2.5 rounded-full bg-white text-black text-[13px] font-bold"
            >
              Impor {preview.seeds.length} Lagu
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
