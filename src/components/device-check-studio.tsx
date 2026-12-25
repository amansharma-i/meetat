"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Headphones,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import { studioSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";
import {
  RESOLUTION_MAP,
  VIRTUAL_BACKGROUNDS,
  getBackgroundCss,
  type VideoResolutionId,
  type VirtualBackgroundId,
} from "@/lib/video-effects";

export type DevicePreferences = {
  audioDeviceId: string;
  videoDeviceId: string;
  speakerDeviceId: string;
  resolution: VideoResolutionId;
  noiseCancellation: boolean;
  mirrorVideo: boolean;
  virtualBg: VirtualBackgroundId;
};

export function loadDevicePreferences(): DevicePreferences {
  if (typeof window === "undefined") {
    return {
      audioDeviceId: "",
      videoDeviceId: "",
      speakerDeviceId: "",
      resolution: "720p",
      noiseCancellation: true,
      mirrorVideo: true,
      virtualBg: "none",
    };
  }
  try {
    return {
      audioDeviceId: window.localStorage.getItem("meetat:audio-device") || "",
      videoDeviceId: window.localStorage.getItem("meetat:video-device") || "",
      speakerDeviceId: window.localStorage.getItem("meetat:speaker-device") || "",
      resolution:
        (window.localStorage.getItem("meetat:resolution") as VideoResolutionId) || "720p",
      noiseCancellation: window.localStorage.getItem("meetat:noise-cancel") !== "false",
      mirrorVideo: window.localStorage.getItem("meetat:mirror-video") !== "false",
      virtualBg:
        (window.localStorage.getItem("meetat:virtual-bg") as VirtualBackgroundId) || "none",
    };
  } catch {
    return {
      audioDeviceId: "",
      videoDeviceId: "",
      speakerDeviceId: "",
      resolution: "720p",
      noiseCancellation: true,
      mirrorVideo: true,
      virtualBg: "none",
    };
  }
}

export function saveDevicePreferences(prefs: DevicePreferences) {
  try {
    window.localStorage.setItem("meetat:audio-device", prefs.audioDeviceId);
    window.localStorage.setItem("meetat:video-device", prefs.videoDeviceId);
    window.localStorage.setItem("meetat:speaker-device", prefs.speakerDeviceId);
    window.localStorage.setItem("meetat:resolution", prefs.resolution);
    window.localStorage.setItem("meetat:noise-cancel", String(prefs.noiseCancellation));
    window.localStorage.setItem("meetat:mirror-video", String(prefs.mirrorVideo));
    window.localStorage.setItem("meetat:virtual-bg", prefs.virtualBg);
  } catch {
    // Ignore storage errors.
  }
}

export function DeviceCheckStudio({
  compact = false,
}: {
  compact?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [prefs, setPrefs] = useState<DevicePreferences>(loadDevicePreferences);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([]);
  const [camActive, setCamActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [soundVol, setSoundVol] = useState(0.8);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPrefs(loadDevicePreferences());
    setSoundVol(studioSound.getVolume());
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setCameras(list.filter((d) => d.kind === "videoinput"));
      setMics(list.filter((d) => d.kind === "audioinput"));
      setSpeakers(list.filter((d) => d.kind === "audiooutput"));
    } catch {
      // Ignore enumerate failures.
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  const attachCameraStream = useCallback((stream: MediaStream | null) => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    attachCameraStream(null);
    setCamActive(false);
  }, [attachCameraStream]);

  const stopMic = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicActive(false);
    setMicLevel(0);
  }, []);

  useEffect(() => {
    if (camActive && streamRef.current) {
      attachCameraStream(streamRef.current);
    }
  }, [camActive, attachCameraStream]);

  useEffect(() => {
    return () => {
      stopCamera();
      stopMic();
    };
  }, [stopCamera, stopMic]);

  const startCameraTest = async (overridePrefs?: DevicePreferences) => {
    const active = overridePrefs ?? prefs;
    stopCamera();
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera testing is unavailable in this browser.");
      return;
    }
    try {
      const res = RESOLUTION_MAP[active.resolution];
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            ...(active.videoDeviceId
              ? { deviceId: { ideal: active.videoDeviceId } }
              : {}),
            width: { ideal: res.width },
            height: { ideal: res.height },
          },
          audio: false,
        });
      } catch {
        // Fallback to any available camera if the preferred device/resolution fails
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setCamActive(true);
      attachCameraStream(stream);
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings?.();
      setStatus(
        settings?.width && settings?.height
          ? `Camera live — ${settings.width}×${settings.height} ready.`
          : "Camera live — preview ready."
      );
      void refreshDevices();
    } catch (err) {
      const detail = err instanceof Error ? err.message : "";
      setError(
        `Could not access camera. Check browser permission or make sure no other app is using it.${
          detail ? ` (${detail})` : ""
        }`
      );
    }
  };

  const startMicTest = async (overridePrefs?: DevicePreferences) => {
    const active = overridePrefs ?? prefs;
    stopMic();
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone testing is unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(active.audioDeviceId ? { deviceId: { exact: active.audioDeviceId } } : {}),
          echoCancellation: true,
          noiseSuppression: active.noiseCancellation,
          autoGainControl: true,
        },
        video: false,
      });
      audioStreamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const loop = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length / 180;
        setMicLevel(Math.min(1, avg));
        rafRef.current = requestAnimationFrame(loop);
      };
      loop();
      setMicActive(true);
      setStatus("Speak into your microphone to see the live meter.");
      void refreshDevices();
    } catch {
      setError("Could not access microphone. Check browser permission or pick another mic.");
    }
  };

  const updatePrefs = (patch: Partial<DevicePreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveDevicePreferences(next);
    if (patch.videoDeviceId !== undefined || patch.resolution !== undefined) {
      if (camActive) void startCameraTest(next);
    }
    if (patch.audioDeviceId !== undefined || patch.noiseCancellation !== undefined) {
      if (micActive) void startMicTest(next);
    }
  };

  const bgCss = getBackgroundCss(prefs.virtualBg);

  return (
    <div
      className={cn(
        "grid gap-6",
        compact ? "grid-cols-1" : "lg:grid-cols-[1.2fr_0.8fr] lg:items-start"
      )}
    >
      {/* Preview Frame */}
      <div className="space-y-4">
        <div
          className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px] glass-panel-strong"
          style={bgCss ? { background: bgCss } : undefined}
        >
          {/* Always mounted so videoRef.current is never null when attaching MediaStream */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn(
              "h-full w-full object-cover object-[center_35%]",
              prefs.mirrorVideo && "-scale-x-100",
              !camActive && "hidden"
            )}
          />
          {camActive && (prefs.virtualBg === "blur-light" || prefs.virtualBg === "blur-strong") && (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0",
                prefs.virtualBg === "blur-light"
                  ? "backdrop-blur-[5px] [mask-image:radial-gradient(ellipse_55%_68%_at_50%_46%,transparent_54%,black_100%)]"
                  : "backdrop-blur-[14px] [mask-image:radial-gradient(ellipse_48%_60%_at_50%_46%,transparent_48%,black_96%)]"
              )}
            />
          )}
          {!camActive && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 studio-mesh-lines bg-studio-deep/55 px-4 text-center">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-studio-raised text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-strong)]">
                <Camera className="h-6 w-6" strokeWidth={1.6} />
              </div>
              <div>
                <p className="text-[14.5px] font-medium text-studio-text">
                  Test your camera &amp; framing
                </p>
                <p className="mt-1 text-[12.5px] text-studio-muted">
                  Click &ldquo;Start camera test&rdquo; to preview HD video and backgrounds.
                </p>
              </div>
            </div>
          )}

          {/* Resolution pill */}
          <div className="absolute left-3.5 top-3.5 rounded-[8px] bg-studio-deep/80 px-2.5 py-1 font-mono text-[11px] text-studio-text backdrop-blur-md shadow-[inset_0_0_0_1px_var(--line-subtle)]">
            {RESOLUTION_MAP[prefs.resolution].label} ·{" "}
            {prefs.noiseCancellation ? "Noise cancel ON" : "Standard audio"}
          </div>

          <div className="absolute inset-x-0 bottom-4 flex flex-wrap items-center justify-center gap-2.5 px-3">
            <button
              type="button"
              onClick={() => (camActive ? stopCamera() : void startCameraTest())}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium cursor-pointer transition-colors",
                camActive
                  ? "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.4)] backdrop-blur-md"
                  : "bg-studio-text text-studio-deep"
              )}
            >
              {camActive ? (
                <VideoOff className="h-4 w-4" strokeWidth={1.7} />
              ) : (
                <Video className="h-4 w-4" strokeWidth={1.7} />
              )}
              {camActive ? "Stop camera" : "Start camera test"}
            </button>

            <button
              type="button"
              onClick={() => (micActive ? stopMic() : void startMicTest())}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium cursor-pointer transition-colors backdrop-blur-md",
                micActive
                  ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                  : "glass-control text-studio-text"
              )}
            >
              {micActive ? (
                <Mic className="h-4 w-4" strokeWidth={1.7} />
              ) : (
                <MicOff className="h-4 w-4" strokeWidth={1.7} />
              )}
              {micActive ? "Stop mic test" : "Test microphone"}
            </button>

            <button
              type="button"
              onClick={() => {
                studioSound.play("fanfare", true);
                setStatus("Played test speaker chime.");
              }}
              className="glass-control inline-flex h-10 items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-medium text-studio-text cursor-pointer"
            >
              <Volume2 className="h-4 w-4 text-signal" strokeWidth={1.7} />
              Test speaker
            </button>
          </div>
        </div>

        {/* Live Microphone Volume Meter */}
        <div className="rounded-[14px] glass-tile p-4">
          <div className="flex items-center justify-between text-[12.5px]">
            <span className="font-medium text-studio-secondary">
              Microphone input level
            </span>
            <span className="font-mono tabular-nums text-studio-muted">
              {micActive ? `${Math.round(micLevel * 100)}%` : "Idle"}
            </span>
          </div>
          <div className="mt-2.5 flex h-3 w-full gap-1 overflow-hidden rounded-full bg-studio-deep/85 p-0.5">
            {Array.from({ length: 24 }).map((_, i) => {
              const threshold = (i + 1) / 24;
              const active = micActive && micLevel >= threshold * 0.85;
              return (
                <div
                  key={i}
                  className={cn(
                    "h-full flex-1 rounded-full transition-colors duration-75",
                    active
                      ? i > 19
                        ? "bg-danger"
                        : i > 14
                        ? "bg-amber"
                        : "bg-signal"
                      : "bg-studio-raised/80"
                  )}
                />
              );
            })}
          </div>
          {status && <p className="mt-2 text-[12px] text-signal">{status}</p>}
          {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}
        </div>
      </div>

      {/* Controls & Device Pickers */}
      <div className="rounded-[18px] glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[16px] font-medium text-studio-text">
              Device configuration
            </h3>
            <p className="text-[12.5px] text-studio-muted">
              Saved automatically for all future meetings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshDevices()}
            aria-label="Refresh connected devices"
            className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label
              htmlFor="dev-cam"
              className="flex items-center gap-1.5 text-[12.5px] font-medium text-studio-secondary"
            >
              <Video className="h-3.5 w-3.5" strokeWidth={1.6} />
              Camera
            </label>
            <select
              id="dev-cam"
              value={prefs.videoDeviceId}
              onChange={(e) => updatePrefs({ videoDeviceId: e.target.value })}
              className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
            >
              <option value="">System default camera</option>
              {cameras.map((c, idx) => (
                <option key={c.deviceId || idx} value={c.deviceId}>
                  {c.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dev-mic"
              className="flex items-center gap-1.5 text-[12.5px] font-medium text-studio-secondary"
            >
              <Mic className="h-3.5 w-3.5" strokeWidth={1.6} />
              Microphone
            </label>
            <select
              id="dev-mic"
              value={prefs.audioDeviceId}
              onChange={(e) => updatePrefs({ audioDeviceId: e.target.value })}
              className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
            >
              <option value="">System default microphone</option>
              {mics.map((m, idx) => (
                <option key={m.deviceId || idx} value={m.deviceId}>
                  {m.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dev-spk"
              className="flex items-center gap-1.5 text-[12.5px] font-medium text-studio-secondary"
            >
              <Headphones className="h-3.5 w-3.5" strokeWidth={1.6} />
              Speakers
            </label>
            <select
              id="dev-spk"
              value={prefs.speakerDeviceId}
              onChange={(e) => updatePrefs({ speakerDeviceId: e.target.value })}
              className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
            >
              <option value="">System default output</option>
              {speakers.map((s, idx) => (
                <option key={s.deviceId || idx} value={s.deviceId}>
                  {s.label || `Speaker ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="block text-[12.5px] font-medium text-studio-secondary">
            HD video quality
          </span>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(["360p", "720p", "1080p"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => updatePrefs({ resolution: r })}
                className={cn(
                  "h-9 rounded-[8px] font-mono text-[12px] cursor-pointer transition-colors",
                  prefs.resolution === r
                    ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                    : "bg-studio-deep/70 text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                )}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[12.5px] font-medium text-studio-secondary">
            Virtual background &amp; blur
          </span>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {VIRTUAL_BACKGROUNDS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => updatePrefs({ virtualBg: bg.id })}
                className={cn(
                  "group flex flex-col items-center gap-1 rounded-[9px] p-1.5 text-[10.5px] cursor-pointer transition-colors",
                  prefs.virtualBg === bg.id
                    ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                    : "bg-studio-deep/60 text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                )}
              >
                <span
                  className="h-6 w-full rounded-[5px] border border-hairline"
                  style={{ background: bg.cssPreview }}
                />
                <span className="truncate w-full text-center">{bg.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-hairline pt-4">
          <label className="flex items-center justify-between gap-3 text-[13px] text-studio-secondary cursor-pointer">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-signal" strokeWidth={1.6} />
              Noise cancellation &amp; echo filter
            </span>
            <input
              type="checkbox"
              checked={prefs.noiseCancellation}
              onChange={(e) => updatePrefs({ noiseCancellation: e.target.checked })}
              className="h-4 w-4 accent-[#2dd4bf]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-[13px] text-studio-secondary cursor-pointer">
            <span>Mirror camera preview</span>
            <input
              type="checkbox"
              checked={prefs.mirrorVideo}
              onChange={(e) => updatePrefs({ mirrorVideo: e.target.checked })}
              className="h-4 w-4 accent-[#2dd4bf]"
            />
          </label>
        </div>

        <div className="border-t border-hairline pt-4">
          <div className="flex items-center justify-between text-[12.5px] text-studio-secondary">
            <span>Meeting sound effects volume</span>
            <span className="font-mono tabular-nums">{Math.round(soundVol * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={soundVol}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              setSoundVol(v);
              studioSound.setVolume(v);
            }}
            className="mt-2 w-full accent-[#2dd4bf]"
          />
        </div>
      </div>
    </div>
  );
}
