import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Trash2,
  CheckCircle2,
  Volume2,
  RefreshCw,
  HardDrive,
  Monitor,
  SlidersHorizontal,
  Download,
  Sparkles,
} from 'lucide-react';
import { auroraEngine } from '../core/audioEngine';
import type {
  AppUpdateInfo,
  AudioQuality,
  OfflineCacheLimitMB,
  OfflineStorageStats,
  OfflineTrackRecord,
} from '../types/music';
import {
  AURORA_SPRINGS,
  AuroraSpringSwitch,
  TactileGlassButton,
} from '../components/AuroraMotion';

interface SettingsViewProps {
  quality: AudioQuality;
  crossfadeSeconds: number;
  sponsorBlockEnabled: boolean;
  autoplayEnabled: boolean;
  audioOutputDeviceId: string;
  offlineTracks: OfflineTrackRecord[];
  offlineStorageStats: OfflineStorageStats;
  appUpdate: AppUpdateInfo | null;
  onBack: () => void;
  onChangeQuality: (q: AudioQuality) => void;
  onChangeCrossfade: (sec: number) => void;
  onToggleSponsorBlock: (enabled: boolean) => void;
  onToggleAutoplay: (enabled: boolean) => void;
  onChangeAudioOutputDevice: (deviceId: string) => Promise<boolean>;
  onChangeOfflineCacheLimit: (limitMB: OfflineCacheLimitMB) => Promise<void>;
  onClearAllOffline: () => Promise<void>;
  onCheckUpdateManual: () => Promise<void>;
  onOpenUpdateDownload: (url: string) => void;
}

interface OutputDeviceOption {
  deviceId: string;
  label: string;
}

const QUALITY_OPTIONS: Array<{ id: AudioQuality; label: string }> = [
  { id: 'high', label: 'Tinggi' },
  { id: 'balanced', label: 'Seimbang' },
  { id: 'dataSaver', label: 'Hemat Kuota' },
];

const CACHE_LIMIT_OPTIONS: Array<{ mb: OfflineCacheLimitMB; label: string }> = [
  { mb: 100, label: '100 MB' },
  { mb: 250, label: '250 MB' },
  { mb: 500, label: '500 MB' },
  { mb: 0, label: 'Tanpa Batas' },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  quality,
  crossfadeSeconds,
  sponsorBlockEnabled,
  autoplayEnabled,
  audioOutputDeviceId,
  offlineTracks,
  offlineStorageStats,
  appUpdate,
  onBack,
  onChangeQuality,
  onChangeCrossfade,
  onToggleSponsorBlock,
  onToggleAutoplay,
  onChangeAudioOutputDevice,
  onChangeOfflineCacheLimit,
  onClearAllOffline,
  onCheckUpdateManual,
  onOpenUpdateDownload,
}) => {
  const [appVersion, setAppVersion] = useState<string>(window.auroraAPI?.version || '1.5.0');
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateCheckNote, setUpdateCheckNote] = useState<string | null>(null);
  const [closeToTray, setCloseToTray] = useState<boolean>(false);
  const [outputDevices, setOutputDevices] = useState<OutputDeviceOption[]>([]);
  const [deviceStatusNote, setDeviceStatusNote] = useState<string | null>(null);
  const [isRefreshingDevices, setIsRefreshingDevices] = useState(false);

  const [cacheCleared, setCacheCleared] = useState(false);
  const [confirmClearOffline, setConfirmClearOffline] = useState(false);
  const [offlineCleared, setOfflineCleared] = useState(false);
  const [isClearingOffline, setIsClearingOffline] = useState(false);

  const cacheTimerRef = useRef<number | null>(null);
  const offlineTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const totalOfflineBytes = useMemo(
    () =>
      offlineStorageStats.usedBytes > 0
        ? offlineStorageStats.usedBytes
        : offlineTracks.reduce((sum, rec) => sum + (Number(rec.fileSizeBytes) || 0), 0),
    [offlineTracks, offlineStorageStats.usedBytes]
  );

  const cacheUsagePercent = useMemo(() => {
    if (offlineStorageStats.maxCacheMB <= 0) return 0;
    const capBytes = offlineStorageStats.maxCacheMB * 1024 * 1024;
    return Math.min(100, Math.round((totalOfflineBytes / capBytes) * 100));
  }, [totalOfflineBytes, offlineStorageStats.maxCacheMB]);

  const handleManualUpdateCheck = async () => {
    setIsCheckingUpdate(true);
    setUpdateCheckNote(null);
    try {
      await onCheckUpdateManual();
      if (mountedRef.current) {
        setUpdateCheckNote('Pemeriksaan pembaruan selesai.');
      }
    } finally {
      if (mountedRef.current) setIsCheckingUpdate(false);
    }
  };

  const refreshOutputDevices = useCallback(async () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      if (mountedRef.current) {
        setOutputDevices([]);
        setDeviceStatusNote('Pemilihan perangkat output tidak didukung pada environment ini.');
      }
      return;
    }
    setIsRefreshingDevices(true);
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices
        .filter((d) => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label?.trim() || `Perangkat Audio ${idx + 1}`,
        }));
      if (mountedRef.current) {
        setOutputDevices(outputs);
        setDeviceStatusNote(null);
      }
    } catch {
      if (mountedRef.current) {
        setDeviceStatusNote('Tidak dapat membaca daftar perangkat audio.');
      }
    } finally {
      if (mountedRef.current) setIsRefreshingDevices(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refreshOutputDevices();

    const api = window.auroraAPI;
    if (api?.window.getCloseToTray) {
      void api.window
        .getCloseToTray()
        .then((enabled) => {
          if (mountedRef.current) setCloseToTray(Boolean(enabled));
        })
        .catch(() => undefined);
    }
    if (api?.window.getVersion) {
      void api.window
        .getVersion()
        .then((ver) => {
          if (mountedRef.current && ver) setAppVersion(ver);
        })
        .catch(() => undefined);
    }

    const handleDeviceChange = () => {
      void refreshOutputDevices();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      mountedRef.current = false;
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      if (cacheTimerRef.current !== null) window.clearTimeout(cacheTimerRef.current);
      if (offlineTimerRef.current !== null) window.clearTimeout(offlineTimerRef.current);
    };
  }, [refreshOutputDevices]);

  const handleToggleCloseToTray = async (next: boolean) => {
    setCloseToTray(next);
    try {
      const persisted = await window.auroraAPI?.window.setCloseToTray(next);
      if (mountedRef.current && typeof persisted === 'boolean') {
        setCloseToTray(persisted);
      }
    } catch {
      // Keep local preview state gracefully
    }
  };

  const handleOutputDeviceChange = async (nextId: string) => {
    const ok = await onChangeAudioOutputDevice(nextId);
    if (!mountedRef.current) return;
    if (!ok && nextId !== 'default') {
      setDeviceStatusNote('Perangkat output tidak mendukung pengalihan langsung, kembali ke Default Sistem.');
    } else {
      setDeviceStatusNote(null);
    }
  };

  const handleClearCache = async () => {
    auroraEngine.clearLocalStreamCache();
    try {
      await window.auroraAPI?.yt.clearCache();
    } catch {
      // ignore IPC errors cleanly
    }
    if (!mountedRef.current) return;
    setCacheCleared(true);
    if (cacheTimerRef.current !== null) window.clearTimeout(cacheTimerRef.current);
    cacheTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setCacheCleared(false);
    }, 2500);
  };

  const handleConfirmClearOffline = async () => {
    setIsClearingOffline(true);
    try {
      await onClearAllOffline();
      if (!mountedRef.current) return;
      setConfirmClearOffline(false);
      setOfflineCleared(true);
      if (offlineTimerRef.current !== null) window.clearTimeout(offlineTimerRef.current);
      offlineTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setOfflineCleared(false);
      }, 2500);
    } finally {
      if (mountedRef.current) setIsClearingOffline(false);
    }
  };

  return (
    <div className="px-7 py-6 space-y-6 pb-12 max-w-[780px] mx-auto">
      <TactileGlassButton
        pressedScale={0.95}
        hoverLift={0}
        onClick={onBack}
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kamu</span>
      </TactileGlassButton>

      <div>
        <h1 className="text-[28px] font-bold tracking-tight text-white">Pengaturan</h1>
        <p className="text-[13px] text-white/50 mt-0.5">
          Kualitas pemutaran, perangkat output, System Tray Windows, dan manajemen penyimpanan
        </p>
      </div>

      {/* Pemutaran & Audio */}
      <section className="space-y-2">
        <div className="px-1 text-[12.5px] font-semibold text-white/60 flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Pemutaran &amp; Audio</span>
        </div>
        <div className="rounded-[18px] ios-card overflow-hidden divide-y divide-white/[0.08]">
          {/* Audio Quality Picker */}
          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[14px] font-medium text-white">Kualitas Audio</div>
                <div className="text-[12px] text-white/50">
                  Pilih kualitas streaming &amp; unduhan YouTube Music
                </div>
              </div>
              <span className="text-[11.5px] font-mono-num text-white/45">
                {quality === 'high' ? 'AAC/Opus Max' : quality === 'balanced' ? '128 kbps' : 'Hemat'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#0e0f14] border border-white/[0.06]">
              {QUALITY_OPTIONS.map((opt) => {
                const active = quality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeQuality(opt.id)}
                    className={`relative py-1.5 rounded-full text-[12.5px] font-semibold transition-colors ${
                      active ? 'text-black' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settingsQualityPill"
                        transition={AURORA_SPRINGS.navLens}
                        className="absolute inset-0 rounded-full bg-white"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Crossfade Slider */}
          <div className="px-4 py-3.5 space-y-2">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-white">Crossfade antar lagu</span>
              <span className="font-mono-num text-[13px] font-semibold text-[#6bdcff]">
                {crossfadeSeconds === 0 ? 'Mati' : `${crossfadeSeconds} dtk`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              step={1}
              value={crossfadeSeconds}
              aria-label="Durasi crossfade antar lagu"
              onChange={(e) => onChangeCrossfade(parseInt(e.target.value, 10))}
              className="aurora-slider w-full"
            />
            <div className="flex justify-between text-[11px] font-mono-num text-white/40">
              <span>0 dtk (Mati)</span>
              <span>4 dtk</span>
              <span>8 dtk</span>
            </div>
          </div>

          {/* SponsorBlock Toggle */}
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <div className="text-[14px] font-medium text-white">SponsorBlock</div>
              <div className="text-[12px] text-white/50">
                Lewati segmen intro, outro, dan jeda non-musik otomatis
              </div>
            </div>
            <AuroraSpringSwitch
              checked={sponsorBlockEnabled}
              onChange={onToggleSponsorBlock}
              ariaLabel="Aktifkan SponsorBlock"
            />
          </div>

          {/* Autoplay Radio Toggle */}
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <div className="text-[14px] font-medium text-white">Radio Putar Otomatis (Autoplay)</div>
              <div className="text-[12px] text-white/50">
                Putar lagu rekomendasi senada otomatis saat antrean selesai
              </div>
            </div>
            <AuroraSpringSwitch
              checked={autoplayEnabled}
              onChange={onToggleAutoplay}
              ariaLabel="Aktifkan Radio Putar Otomatis"
            />
          </div>

          {/* Output Audio Device Selector */}
          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-white/65 shrink-0" />
                <div>
                  <div className="text-[14px] font-medium text-white">Perangkat Output Audio</div>
                  <div className="text-[12px] text-white/50">
                    Pilih speaker, headphone, atau DAC tujuan audio Windows
                  </div>
                </div>
              </div>
              <TactileGlassButton
                pressedScale={0.93}
                hoverLift={0}
                onClick={() => void refreshOutputDevices()}
                className="w-8 h-8 rounded-full bg-[#212229] hover:bg-white/15 text-white/75 hover:text-white flex items-center justify-center shrink-0"
                title="Segarkan daftar perangkat"
                aria-label="Segarkan daftar perangkat audio"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingDevices ? 'animate-spin text-[#6bdcff]' : ''}`} />
              </TactileGlassButton>
            </div>
            <select
              aria-label="Perangkat output audio"
              value={
                outputDevices.some((d) => d.deviceId === audioOutputDeviceId)
                  ? audioOutputDeviceId
                  : 'default'
              }
              onChange={(e) => void handleOutputDeviceChange(e.target.value)}
              className="w-full h-10 px-3.5 rounded-[12px] bg-[#1e2028] border border-white/[0.08] text-[13px] text-white outline-none focus:border-white/25 transition-colors cursor-pointer"
            >
              <option value="default" className="bg-[#16171d] text-white">
                Default Sistem Windows
              </option>
              {outputDevices.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId} className="bg-[#16171d] text-white">
                  {dev.label}
                </option>
              ))}
            </select>
            {deviceStatusNote && (
              <div className="text-[11.5px] text-white/50">{deviceStatusNote}</div>
            )}
          </div>
        </div>
      </section>

      {/* Desktop & System Tray */}
      <section className="space-y-2">
        <div className="px-1 text-[12.5px] font-semibold text-white/60 flex items-center gap-1.5">
          <Monitor className="w-3.5 h-3.5" />
          <span>Desktop Windows</span>
        </div>
        <div className="rounded-[18px] ios-card overflow-hidden divide-y divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <div className="text-[14px] font-medium text-white">
                Minimize ke System Tray saat ditutup
              </div>
              <div className="text-[12px] text-white/50">
                Sembunyikan jendela ke ikon tray agar musik tetap diputar di latar belakang
              </div>
            </div>
            <AuroraSpringSwitch
              checked={closeToTray}
              onChange={(next) => void handleToggleCloseToTray(next)}
              ariaLabel="Minimize ke System Tray saat ditutup"
            />
          </div>
        </div>
      </section>

      {/* Penyimpanan & Cache */}
      <section className="space-y-2">
        <div className="px-1 text-[12.5px] font-semibold text-white/60 flex items-center gap-1.5">
          <HardDrive className="w-3.5 h-3.5" />
          <span>Penyimpanan &amp; Cache</span>
        </div>
        <div className="rounded-[18px] ios-card overflow-hidden divide-y divide-white/[0.08]">
          {/* Configurable Offline / Stream Cache Storage Limit + LRU Indicator */}
          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[14px] font-medium text-white">Batas Cache Offline / Stream</div>
                <div className="text-[12px] text-white/50">
                  Otomatis pangkas file paling jarang diputar (LRU) saat melebihi batas
                </div>
              </div>
              <span className="text-[11.5px] font-mono-num text-[#6bdcff] shrink-0">
                {formatBytes(totalOfflineBytes)}
                {offlineStorageStats.maxCacheMB > 0 ? ` / ${offlineStorageStats.maxCacheMB} MB` : ' • Tanpa Batas'}
              </span>
            </div>

            {offlineStorageStats.maxCacheMB > 0 && (
              <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    cacheUsagePercent >= 88 ? 'bg-[#ff578a]' : 'bg-[#6bdcff]'
                  }`}
                  style={{ width: `${cacheUsagePercent}%` }}
                />
              </div>
            )}

            <div className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[#0e0f14] border border-white/[0.06]">
              {CACHE_LIMIT_OPTIONS.map((opt) => {
                const active = offlineStorageStats.maxCacheMB === opt.mb;
                return (
                  <button
                    key={opt.mb}
                    type="button"
                    onClick={() => void onChangeOfflineCacheLimit(opt.mb)}
                    className={`relative py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                      active ? 'text-black' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settingsCacheLimitPill"
                        transition={AURORA_SPRINGS.navLens}
                        className="absolute inset-0 rounded-full bg-white"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clear Offline Downloads with inline confirmation */}
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <div className="text-[14px] font-medium text-white">Unduhan Offline</div>
              <div className="text-[12px] text-white/50 font-mono-num">
                {offlineTracks.length} lagu tersimpan • {formatBytes(totalOfflineBytes)}
              </div>
            </div>
            {confirmClearOffline ? (
              <div className="flex items-center gap-2 shrink-0">
                <TactileGlassButton
                  pressedScale={0.94}
                  hoverLift={0}
                  disabled={isClearingOffline}
                  onClick={() => setConfirmClearOffline(false)}
                  className="px-3 py-1.5 rounded-full bg-[#212229] hover:bg-white/15 text-[12px] font-semibold text-white/80"
                >
                  Batal
                </TactileGlassButton>
                <TactileGlassButton
                  pressedScale={0.94}
                  hoverLift={0}
                  disabled={isClearingOffline}
                  onClick={() => void handleConfirmClearOffline()}
                  className="px-3.5 py-1.5 rounded-full bg-[#fa2d55] hover:bg-[#ff4268] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isClearingOffline ? 'Menghapus...' : 'Konfirmasi Hapus'}</span>
                </TactileGlassButton>
              </div>
            ) : (
              <TactileGlassButton
                pressedScale={0.94}
                hoverLift={0}
                disabled={offlineTracks.length === 0 && !offlineCleared}
                onClick={() => setConfirmClearOffline(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#212229] hover:bg-[#fa2d55]/20 hover:text-[#ff578a] text-[12.5px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors shrink-0"
              >
                {offlineCleared ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#47ebad]" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{offlineCleared ? 'Terhapus' : 'Hapus Semua'}</span>
              </TactileGlassButton>
            )}
          </div>

          {/* Clear Stream Cache */}
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <div className="text-[14px] font-medium text-white">Cache Stream Audio</div>
              <div className="text-[12px] text-white/50">
                Segarkan tautan stream YouTube Music dan buffer RAM lokal
              </div>
            </div>
            <TactileGlassButton
              pressedScale={0.94}
              hoverLift={0}
              onClick={() => void handleClearCache()}
              className="px-3.5 py-1.5 rounded-full bg-[#212229] hover:bg-white/15 text-[12.5px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
            >
              {cacheCleared ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#47ebad]" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>{cacheCleared ? 'Dibersihkan' : 'Bersihkan'}</span>
            </TactileGlassButton>
          </div>
        </div>
      </section>

      {/* Aplikasi grouped rows */}
      <section className="space-y-2">
        <div className="px-1 text-[12.5px] font-semibold text-white/60">Aplikasi &amp; Pembaruan</div>
        <div className="rounded-[18px] ios-card overflow-hidden divide-y divide-white/[0.08]">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 text-[14px]">
            <div>
              <div className="text-white font-medium">Versi Aurora</div>
              <div className="text-[12px] text-white/50 font-mono-num">
                v{appVersion}
                {appUpdate?.hasUpdate
                  ? ` • Pembaruan v${appUpdate.latestVersion} tersedia`
                  : updateCheckNote
                    ? ` • Sudah versi terbaru`
                    : ''}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {appUpdate?.hasUpdate ? (
                <TactileGlassButton
                  pressedScale={0.95}
                  hoverLift={0}
                  onClick={() => onOpenUpdateDownload(appUpdate.downloadUrl)}
                  className="px-3.5 py-1.5 rounded-full bg-white text-black text-[12px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh v{appUpdate.latestVersion}</span>
                </TactileGlassButton>
              ) : (
                <TactileGlassButton
                  pressedScale={0.95}
                  hoverLift={0}
                  disabled={isCheckingUpdate}
                  onClick={() => void handleManualUpdateCheck()}
                  className="px-3.5 py-1.5 rounded-full bg-[#212229] hover:bg-white/15 text-[12px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin text-[#6bdcff]' : ''}`} />
                  <span>{isCheckingUpdate ? 'Memeriksa...' : 'Periksa Pembaruan'}</span>
                </TactileGlassButton>
              )}
            </div>
          </div>
          {appUpdate?.hasUpdate && appUpdate.changelog && (
            <div className="px-4 py-3 bg-[#6bdcff]/[0.05] text-[12px] text-white/75 flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#6bdcff] shrink-0 mt-0.5" />
              <span>{appUpdate.changelog}</span>
            </div>
          )}
          <div className="flex items-center justify-between px-4 py-3.5 text-[14px]">
            <span className="text-white">Audio Engine</span>
            <span className="text-white/55">WebAudio 5-Band + 8D Spatial &amp; Reverb DSP</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3.5 text-[14px]">
            <span className="text-white">Ekspor Poster Video &amp; Live Photo</span>
            <span className="text-white/55">FFmpeg Terintegrasi</span>
          </div>
        </div>
      </section>

      {/* YouTube Music Desktop Keyboard Shortcuts */}
      <section className="space-y-2">
        <div className="px-1 text-[12.5px] font-semibold text-white/60">
          Pintasan Keyboard (Standar YouTube Music)
        </div>
        <div className="rounded-[18px] ios-card overflow-hidden divide-y divide-white/[0.08]">
          {[
            ['Putar / Jeda', 'Spasi / K / ;'],
            ['Lagu Berikutnya (Skip)', 'Shift + N'],
            ['Lagu Sebelumnya', 'Shift + P'],
            ['Mundur / Maju 10 detik', 'J / L atau Panah Kiri / Kanan'],
            ['Volume Naik / Turun', '+ / - atau Panah Atas / Bawah'],
            ['Bisukan / Bunyikan Audio', 'M'],
            ['Ganti Mode Acak (Urut / Acak / Pintar)', 'S'],
            ['Ganti Mode Ulang', 'R'],
            ['Buka Pemutar Penuh', 'F'],
            ['Buka / Tutup Antrean', 'Q'],
            ['Pencarian Cepat', '/'],
          ].map(([desc, key]) => (
            <div key={desc} className="flex items-center justify-between px-4 py-2.5 text-[13.5px]">
              <span className="text-white/85">{desc}</span>
              <kbd className="font-mono-num px-2.5 py-0.5 rounded-md bg-[#212229] text-[11.5px] text-white/80">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
