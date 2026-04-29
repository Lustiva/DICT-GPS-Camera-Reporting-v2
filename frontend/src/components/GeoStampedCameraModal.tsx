import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Webcam from "react-webcam";
import { Camera, MapPin, Repeat, X } from "lucide-react";

/* ───────── types ───────── */
type CameraFacing = "environment" | "user";

interface GeoStampedCameraModalProps {
  /** Visible or not */
  open: boolean;
  /** Called when the user closes the camera without capturing */
  onClose: () => void;
  /** Called with the composited image File + a data-URL preview */
  onCapture: (file: File, previewUrl: string) => void;
  /** Name shown on the stamp's "Captured for:" line */
  employeeName?: string;
  /** Employee number shown on the stamp */
  employeeNo?: string;
}

/* ───────── helpers (same as EmployeeCameraPage) ───────── */

async function reverseGeocode(lat: number, lng: number) {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lng));
  url.searchParams.set("zoom", "18");
  url.searchParams.set("addressdetails", "1");

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Failed to resolve address");
  const data = (await response.json()) as { display_name?: string };
  return data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function formatMainLocation(fullAddress: string) {
  const parts = fullAddress
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 3) {
    return `${parts[0]}, ${parts[Math.max(parts.length - 2, 1)]}, ${parts[parts.length - 1]}`;
  }
  return fullAddress;
}

function formatTimestamp(value: Date) {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayName = days[value.getDay()];
  const datePart = value.toLocaleDateString("en-GB");
  const timePart = value.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const offsetMinutes = -value.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const offsetHours = String(Math.floor(abs / 60)).padStart(2, "0");
  const offsetMins = String(abs % 60).padStart(2, "0");
  return `${dayName}, ${datePart} ${timePart} GMT ${sign}${offsetHours}:${offsetMins}`;
}

/* ───────── component ───────── */

export default function GeoStampedCameraModal({
  open,
  onClose,
  onCapture,
  employeeName = "Unknown",
  employeeNo = "-",
}: GeoStampedCameraModalProps) {
  const webcamRef = useRef<Webcam | null>(null);

  const [cameraFacing, setCameraFacing] = useState<CameraFacing>("environment");
  const [strictRearCamera, setStrictRearCamera] = useState(true);
  const [cameraError, setCameraError] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);

  const videoConstraints = useMemo<MediaTrackConstraints>(() => {
    if (cameraFacing === "environment" && strictRearCamera) {
      return { facingMode: { exact: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } };
    }
    return { facingMode: { ideal: cameraFacing }, width: { ideal: 1920 }, height: { ideal: 1080 } };
  }, [cameraFacing, strictRearCamera]);

  /* ── geolocation ── */
  const fetchLocation = useCallback(() => {
    setGeoError("");
    setGeoLoading(true);
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not available.");
      setGeoLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const nextLat = pos.coords.latitude;
          const nextLng = pos.coords.longitude;
          setLat(nextLat);
          setLng(nextLng);
          setAccuracy(pos.coords.accuracy);
          setAddress(await reverseGeocode(nextLat, nextLng));
        } catch {
          const nextLat = pos.coords.latitude;
          const nextLng = pos.coords.longitude;
          setGeoError("Address lookup failed.");
          setAddress(`${nextLat.toFixed(6)}, ${nextLng.toFixed(6)}`);
        } finally {
          setGeoLoading(false);
        }
      },
      (err) => {
        setGeoError(err.message || "Failed to get GPS.");
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    if (open) fetchLocation();
  }, [open, fetchLocation]);

  /* ── lock body scroll ── */
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  /* ── camera helpers ── */
  const handleSwitchCamera = () => {
    setCameraError("");
    setCameraFacing((prev) => {
      const next = prev === "environment" ? "user" : "environment";
      setStrictRearCamera(next === "environment");
      return next;
    });
  };

  /* ── tile-based satellite map (reused from EmployeeCameraPage) ── */
  const loadStaticMapImage = async (
    latitude: number,
    longitude: number,
    acc?: number,
  ): Promise<HTMLImageElement> => {
    const zoom = 19;
    const n = Math.pow(2, zoom);
    const xTileExact = ((longitude + 180) / 360) * n;
    const latRad = (latitude * Math.PI) / 180;
    const yTileExact =
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

    const tileX = Math.floor(xTileExact);
    const tileY = Math.floor(yTileExact);
    const tileSize = 256;
    const offsetX = (xTileExact - tileX) * tileSize;
    const offsetY = (yTileExact - tileY) * tileSize;

    const gridSize = 3;
    const mapCanvas = document.createElement("canvas");
    mapCanvas.width = tileSize * gridSize;
    mapCanvas.height = tileSize * gridSize;
    const mctx = mapCanvas.getContext("2d")!;

    const loadImage = (src: string): Promise<HTMLImageElement> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Tile load failed"));
        img.src = src;
      });

    const promises: Promise<void>[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tileUrl = `https://tile.openstreetmap.org/${zoom}/${tileX + dx}/${tileY + dy}.png`;
        promises.push(
          loadImage(tileUrl)
            .then((tileImg) => {
              mctx.drawImage(tileImg, (dx + 1) * tileSize, (dy + 1) * tileSize, tileSize, tileSize);
            })
            .catch(() => { }),
        );
      }
    }
    await Promise.all(promises);

    const centerX = tileSize + offsetX;
    const centerY = tileSize + offsetY;

    // GPS accuracy circle
    if (acc && acc > 0 && acc < 500) {
      const metersPerPixel =
        (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / Math.pow(2, zoom);
      const radiusPixels = Math.max(15, Math.min(60, acc / metersPerPixel));
      mctx.beginPath();
      mctx.arc(centerX, centerY, radiusPixels + 8, 0, Math.PI * 2);
      mctx.fillStyle = "rgba(59,130,246,0.15)";
      mctx.fill();
      mctx.beginPath();
      mctx.arc(centerX, centerY, radiusPixels, 0, Math.PI * 2);
      mctx.strokeStyle = "rgba(59,130,246,0.6)";
      mctx.lineWidth = 3;
      mctx.stroke();
      mctx.fillStyle = "rgba(59,130,246,0.1)";
      mctx.fill();
    }

    // Red pin marker
    const pinSize = 40;
    const pinWidth = 26;
    mctx.save();
    mctx.shadowColor = "rgba(0,0,0,0.5)";
    mctx.shadowBlur = 6;
    mctx.shadowOffsetY = 3;
    mctx.translate(centerX, centerY);
    mctx.beginPath();
    mctx.moveTo(0, 0);
    mctx.quadraticCurveTo(-pinWidth / 2, -pinSize * 0.5, -pinWidth / 2, -pinSize * 0.75);
    mctx.arc(0, -pinSize * 0.75, pinWidth / 2, Math.PI, 0);
    mctx.quadraticCurveTo(pinWidth / 2, -pinSize * 0.5, 0, 0);
    mctx.closePath();
    mctx.fillStyle = "#FF4444";
    mctx.fill();
    mctx.strokeStyle = "#FFFFFF";
    mctx.lineWidth = 3;
    mctx.stroke();
    mctx.beginPath();
    mctx.arc(0, -pinSize * 0.75, 6, 0, Math.PI * 2);
    mctx.fillStyle = "#FFFFFF";
    mctx.fill();
    mctx.restore();
    mctx.shadowColor = "transparent";
    mctx.shadowBlur = 0;
    mctx.shadowOffsetY = 0;

    return new Promise<HTMLImageElement>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.src = mapCanvas.toDataURL("image/png");
    });
  };

  /* ── text-wrapping helper (reused from EmployeeCameraPage) ── */
  const drawWrappedTextBlock = (
    ctx: CanvasRenderingContext2D,
    opts: {
      text: string;
      x: number;
      y: number;
      maxWidth: number;
      maxLines: number;
      fontSize: number;
      fontWeight: 400 | 500 | 600 | 700;
      lineHeight: number;
    },
  ) => {
    const { text, x, y, maxWidth, maxLines, fontSize, fontWeight, lineHeight } = opts;
    ctx.font = `${fontWeight} ${fontSize}px Arial, Helvetica, sans-serif`;
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    const clipped = lines.slice(0, Math.max(1, maxLines));
    if (lines.length > clipped.length) {
      let last = clipped[clipped.length - 1];
      while (last.length > 1 && ctx.measureText(`${last}...`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      clipped[clipped.length - 1] = `${last}...`;
    }
    clipped.forEach((line, i) => {
      ctx.fillText(line, x, y + i * lineHeight);
    });
    return y + clipped.length * lineHeight;
  };

  /* ── capture & composite ── */
  const handleCapture = async () => {
    if (lat === null || lng === null) return;
    const video = webcamRef.current?.video as HTMLVideoElement | undefined;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    setIsCapturing(true);

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setIsCapturing(false);
      return;
    }

    const capturedDate = new Date();
    const fullAddress = address || `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Overlay dimensions
    const overlayHeight = canvas.height * 0.24;
    const overlayY = canvas.height - overlayHeight;
    const horizontalPad = canvas.width * 0.02;
    const verticalPad = overlayHeight * 0.09;
    const mapSize = Math.min(overlayHeight - verticalPad * 2, canvas.width * 0.3);
    const mapX = horizontalPad;
    const mapY = overlayY + verticalPad;

    // Semi-transparent dark overlay bar
    ctx.fillStyle = "rgba(0, 0, 0, 0.15)";
    ctx.fillRect(0, overlayY, canvas.width, overlayHeight);

    // Draw satellite map snippet
    try {
      const mapImage = await loadStaticMapImage(lat, lng, accuracy ?? undefined);
      ctx.drawImage(mapImage, mapX, mapY, mapSize, mapSize);
    } catch {
      ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
      ctx.fillRect(mapX, mapY, mapSize, mapSize);
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = Math.max(1, canvas.width * 0.0025);
    ctx.strokeRect(mapX, mapY, mapSize, mapSize);

    // Text block
    const textX = mapX + mapSize + horizontalPad;
    const textWidth = canvas.width - textX - horizontalPad;
    const textTop = overlayY + verticalPad;
    const textHeight = overlayHeight - verticalPad * 2;
    const bodyLineHeight = textHeight / 8;
    const mainLineHeight = bodyLineHeight * 1.35;
    const gap = bodyLineHeight * 0.12;
    const mainFontSize = mainLineHeight * 0.92;
    const bodyFontSize = bodyLineHeight * 0.90;

    const mainLocation = formatMainLocation(fullAddress);
    const coordsLine = `Lat ${lat.toFixed(6)}° Long ${lng.toFixed(6)}°`;
    const timestampLine = formatTimestamp(capturedDate);
    const employeeLine = `Profile: ${employeeName} (${employeeNo})`;

    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    let y = textTop;

    // Main location (bold)
    y = drawWrappedTextBlock(ctx, {
      text: mainLocation,
      x: textX,
      y,
      maxWidth: textWidth,
      maxLines: 1,
      fontSize: mainFontSize,
      fontWeight: 700,
      lineHeight: mainLineHeight,
    });
    y += gap;

    // Full address
    y = drawWrappedTextBlock(ctx, {
      text: fullAddress,
      x: textX,
      y,
      maxWidth: textWidth,
      maxLines: 2,
      fontSize: bodyFontSize,
      fontWeight: 500,
      lineHeight: bodyLineHeight,
    });
    y += gap;

    // Coordinates
    y = drawWrappedTextBlock(ctx, {
      text: coordsLine,
      x: textX,
      y,
      maxWidth: textWidth,
      maxLines: 1,
      fontSize: bodyFontSize,
      fontWeight: 500,
      lineHeight: bodyLineHeight,
    });
    y += gap;

    // Timestamp
    y = drawWrappedTextBlock(ctx, {
      text: timestampLine,
      x: textX,
      y,
      maxWidth: textWidth,
      maxLines: 1,
      fontSize: bodyFontSize,
      fontWeight: 500,
      lineHeight: bodyLineHeight,
    });
    y += gap;

    // Employee line
    drawWrappedTextBlock(ctx, {
      text: employeeLine,
      x: textX,
      y,
      maxWidth: textWidth,
      maxLines: 1,
      fontSize: bodyFontSize,
      fontWeight: 600,
      lineHeight: bodyLineHeight,
    });

    // Convert to blob
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });

    if (!blob) {
      setIsCapturing(false);
      return;
    }

    // Flash effect
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 200);

    const file = new File([blob], `geo-profile-${Date.now()}.jpg`, { type: "image/jpeg" });
    const previewUrl = canvas.toDataURL("image/jpeg", 0.92);

    setIsCapturing(false);
    onCapture(file, previewUrl);
  };

  const displayAddress =
    address || (geoLoading ? "Resolving address..." : lat !== null ? `${lat.toFixed(6)}, ${lng?.toFixed(6)}` : "GPS not ready");

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-black">
      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-3">
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
          aria-label="Close camera"
        >
          <X size={22} />
        </button>
        <button
          type="button"
          onClick={handleSwitchCamera}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
          aria-label="Switch camera"
        >
          <Repeat size={18} />
        </button>
      </div>

      {/* Camera feed */}
      <div className="relative flex-1 overflow-hidden">
        <Webcam
          ref={webcamRef}
          audio={false}
          mirrored={cameraFacing === "user"}
          screenshotFormat="image/jpeg"
          className="absolute inset-0 h-full w-full object-cover"
          videoConstraints={videoConstraints}
          onUserMedia={() => setCameraError("")}
          onUserMediaError={() => {
            if (cameraFacing === "environment" && strictRearCamera) {
              setStrictRearCamera(false);
              return;
            }
            setCameraError("Unable to access camera. Check browser permissions.");
          }}
        />

        {/* Flash animation */}
        <div
          className={`pointer-events-none absolute inset-0 z-30 bg-white transition-opacity duration-150 ${isFlashing ? "opacity-100" : "opacity-0"
            }`}
        />

        {/* Camera error */}
        {cameraError && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-6">
            <p className="rounded-xl bg-red-900/40 px-5 py-4 text-center text-sm text-red-200 border border-red-500/30">
              {cameraError}
            </p>
          </div>
        )}

        {/* Location overlay (top) */}
        {lat !== null && lng !== null && (
          <div className="absolute left-3 right-3 top-16 z-10 sm:left-4 sm:right-4">
            <div className="rounded-lg border border-white/20 bg-black/55 px-3 py-2 text-white shadow-lg backdrop-blur-sm">
              <div className="flex items-center gap-1.5">
                <MapPin size={12} className="shrink-0 text-red-400" />
                <p className="truncate text-[11px] font-semibold text-white">{displayAddress}</p>
              </div>
              <p className="mt-0.5 font-mono text-[10px] text-white/70">
                Lat: {lat.toFixed(6)} Long: {lng?.toFixed(6)}
              </p>
              <p className="mt-0.5 text-[10px] text-white/55">
                {new Date().toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  hour12: true,
                })}{" "}
                • {new Date().toLocaleDateString("en-GB")}
              </p>
            </div>
          </div>
        )}

        {geoError && (
          <div className="absolute left-3 right-3 top-16 z-10">
            <p className="rounded-lg border border-red-500/30 bg-red-900/40 px-3 py-2 text-[11px] text-red-200 backdrop-blur-sm">
              {geoError}
            </p>
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <div className="flex shrink-0 items-center justify-center gap-6 bg-black/90 px-4 py-5 sm:py-6">
        <p className="absolute left-4 text-[10px] text-white/50">
          {employeeName}
        </p>
        {/* Shutter button */}
        <button
          type="button"
          onClick={() => void handleCapture()}
          disabled={isCapturing || lat === null || lng === null}
          className="group relative flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white/85 bg-transparent transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          title="Capture geo-stamped photo"
        >
          <span className="absolute h-[58px] w-[58px] rounded-full bg-white transition-transform group-hover:scale-95 group-active:scale-90 flex items-center justify-center">
            <Camera size={24} className="text-navy-900" />
          </span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
