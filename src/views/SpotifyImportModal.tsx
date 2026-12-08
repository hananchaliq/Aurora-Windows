import React, { useState } from 'react';
import { X, DownloadCloud, Loader2, CheckCircle2 } from 'lucide-react';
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

  if (!open) return null;

  const handlePreview = async () => {
    if (!url.trim()) return;
    if (!window.auroraAPI) {
      setStatus('Fitur impor Spotify langsung membutuhkan aplikasi desktop Aurora-Windows.');
      return;
    }
    setIsLoading(true);
    setStatus(null);
    try {
      const res = await window.auroraAPI.spotify.preview(url.trim());
      setPreview(res);
      setStatus(`Ditemukan ${res.seeds.length} lagu di "${res.title}". Siap dicocokkan ke YouTube Music!`);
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
      setStatus(`Berhasil mengimpor ${matched.length} lagu ke playlist "${preview.title}"!`);
      window.setTimeout(() => {
        setPreview(null);
        setUrl('');
        onClose();
      }, 900);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Gagal mencocokkan lagu.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl aurora-glass-panel p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-bold text-white">
            <DownloadCloud className="w-5 h-5 text-emerald-300" />
            <span>Impor Playlist & Album Spotify (Gratis)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-white/55 leading-relaxed">
          Tempel tautan playlist atau album publik Spotify (`https://open.spotify.com/playlist/...`). Tanpa API key, tanpa login Spotify.
        </p>

        <div className="flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://open.spotify.com/playlist/..."
            className="flex-1 h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/12 text-xs text-white placeholder:text-white/35 outline-none focus:border-emerald-300/50"
          />
          <button
            type="button"
            disabled={isLoading || !url.trim()}
            onClick={() => void handlePreview()}
            className="tactile-btn px-4 rounded-xl bg-white text-[#080a10] text-xs font-bold disabled:opacity-45"
          >
            Pratinjau
          </button>
        </div>

        {status && (
          <div className="p-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-emerald-200 flex items-center gap-2">
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{status}</span>
          </div>
        )}

        {preview && (
          <div className="space-y-3">
            <div className="max-h-48 overflow-y-auto rounded-xl bg-black/35 border border-white/[0.08] p-2.5 space-y-1.5">
              {preview.seeds.slice(0, 25).map((s, i) => (
                <div key={i} className="text-xs flex justify-between gap-2 text-white/80">
                  <span className="truncate font-medium">{s.title}</span>
                  <span className="text-white/45 truncate shrink-0 max-w-[160px]">{s.artist}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleImportNow()}
              className="tactile-btn w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-300 to-cyan-300 text-[#070a10] text-xs font-extrabold"
            >
              Impor {preview.seeds.length} Lagu ke Pustaka Aurora
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
