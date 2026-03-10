import axios from "axios";
import {
  CheckCircle2,
  LocateFixed,
  MapPin,
  RefreshCw,
  Repeat,
  RotateCcw,
  Settings2,
  UploadCloud,
  Zap,
  ZapOff,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import Webcam from "react-webcam";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { userPinpointIcon } from "../../lib/mapIcons";

type CameraFacing = "environment" | "user";

const eventOptions = [
  "Road Damage",
  "Flood",
  "Telecom Outage",
  "Power Interruption",
  "Public Safety Incident",
  "OTHER",
];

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
  if (!response.ok) {
    throw new Error("Failed to resolve address");
  }
  const data = (await response.json()) as { display_name?: string };
  return data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

export default function EmployeeCameraPage() {
  const webcamRef = useRef<Webcam | null>(null);
  const { user } = useAuth();

  const [cameraFacing, setCameraFacing] = useState<CameraFacing>("environment");
  const [strictRearCamera, setStrictRearCamera] = useState(true);
  const [cameraError, setCameraError] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [eventType, setEventType] = useState(eventOptions[0]);
  const [customEventType, setCustomEventType] = useState("");
  const [description, setDescription] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [captureError, setCaptureError] = useState("");
  const [capturePreview, setCapturePreview] = useState("");
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedAt, setCapturedAt] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);

  const resolvedEventType = useMemo(() => {
    return eventType === "OTHER" ? customEventType.trim() : eventType;
  }, [eventType, customEventType]);

  const videoConstraints = useMemo<MediaTrackConstraints>(() => {
    if (cameraFacing === "environment" && strictRearCamera) {
      return {
        facingMode: { exact: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      };
    }

    return {
      facingMode: { ideal: cameraFacing },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    };
  }, [cameraFacing, strictRearCamera]);

  const fetchLocation = () => {
    setGeoError("");
    setGeoLoading(true);
    setUploadMessage("");

    if (!navigator.geolocation) {
      setGeoError("Geolocation is not available in this browser.");
      setGeoLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const nextLat = position.coords.latitude;
          const nextLng = position.coords.longitude;
          const nextAccuracy = position.coords.accuracy;
          setLat(nextLat);
          setLng(nextLng);
          setAccuracy(nextAccuracy);
          const resolvedAddress = await reverseGeocode(nextLat, nextLng);
          setAddress(resolvedAddress);
        } catch (error) {
          setGeoError("Address lookup failed. Coordinates are still captured.");
          const nextLat = position.coords.latitude;
          const nextLng = position.coords.longitude;
          setAddress(`${nextLat.toFixed(6)}, ${nextLng.toFixed(6)}`);
        } finally {
          setGeoLoading(false);
        }
      },
      (error) => {
        setGeoError(error.message || "Failed to retrieve GPS location.");
        setGeoLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  useEffect(() => {
    fetchLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inspectTorchSupport = () => {
    const video = webcamRef.current?.video as HTMLVideoElement | undefined;
    const stream = video?.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks()[0];

    if (!track || typeof track.getCapabilities !== "function") {
      setTorchSupported(false);
      return;
    }

    const capabilities = track.getCapabilities() as MediaTrackCapabilities & {
      torch?: boolean;
    };
    setTorchSupported(Boolean(capabilities.torch));
  };

  const handleUserMedia = () => {
    setCameraError("");
    inspectTorchSupport();
  };

  const handleToggleTorch = async () => {
    const video = webcamRef.current?.video as HTMLVideoElement | undefined;
    const stream = video?.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks()[0];

    if (!track) {
      return;
    }

    try {
      await track.applyConstraints({
        advanced: [{ torch: !torchEnabled } as MediaTrackConstraintSet],
      });
      setTorchEnabled((prev) => !prev);
    } catch {
      setCaptureError("Torch is not available for this camera.");
    }
  };

  const handleSwitchCamera = () => {
    setCaptureError("");
    setCameraError("");
    setTorchEnabled(false);
    setCameraFacing((prev) => {
      const next = prev === "environment" ? "user" : "environment";
      setStrictRearCamera(next === "environment");
      return next;
    });
  };

  const handleCapture = async () => {
    setCaptureError("");
    setUploadMessage("");

    if (!resolvedEventType) {
      setCaptureError("Please select or enter an event type in Details.");
      setShowDetails(true);
      return;
    }

    if (lat === null || lng === null) {
      setCaptureError("GPS location is required before capture.");
      return;
    }

    const video = webcamRef.current?.video as HTMLVideoElement | undefined;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCaptureError("Camera stream is not ready.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");

    if (!ctx) {
      setCaptureError("Canvas is not supported.");
      return;
    }

    const loadStaticMapImage = async (latitude: number, longitude: number, accuracy?: number): Promise<HTMLImageElement> => {
      // Get tile coordinates for the center point at zoom 15
      const zoom = 15;
      const tileX = Math.floor(((longitude + 180) / 360) * Math.pow(2, zoom));
      const tileY = Math.floor(
        ((1 - Math.log(Math.tan((latitude * Math.PI) / 180) + 1 / Math.cos((latitude * Math.PI) / 180)) / Math.PI) / 2) * Math.pow(2, zoom)
      );

      // Load 3x3 grid of tiles around center
      const tileSize = 256;
      const gridSize = 3;
      const canvas = document.createElement("canvas");
      canvas.width = tileSize * gridSize;
      canvas.height = tileSize * gridSize;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas not supported");

      const loadImage = (src: string): Promise<HTMLImageElement> =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("Tile load failed"));
          img.src = src;
        });

      // Load all tiles
      const loadPromises: Promise<void>[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tileUrl = `https://tile.openstreetmap.org/${zoom}/${tileX + dx}/${tileY + dy}.png`;
          loadPromises.push(
            loadImage(tileUrl)
              .then((tileImg) => {
                ctx.drawImage(
                  tileImg,
                  (dx + 1) * tileSize,
                  (dy + 1) * tileSize,
                  tileSize,
                  tileSize
                );
              })
              .catch(() => {
                // Skip failed tiles
              })
          );
        }
      }

      await Promise.all(loadPromises);

      const centerX = tileSize * 1.5;
      const centerY = tileSize * 1.5;

      // Draw GPS accuracy circle (blue semi-transparent ring) - represents live location accuracy
      if (accuracy && accuracy > 0 && accuracy < 500) {
        // Convert meters to pixels (approximate at zoom 15)
        const metersPerPixel = 156543.03392 * Math.cos(latitude * Math.PI / 180) / Math.pow(2, zoom);
        const radiusPixels = Math.max(15, Math.min(60, accuracy / metersPerPixel));
        
        // Outer glow for accuracy
        ctx.beginPath();
        ctx.arc(centerX, centerY, radiusPixels + 8, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(59, 130, 246, 0.15)";
        ctx.fill();
        
        // Accuracy circle
        ctx.beginPath();
        ctx.arc(centerX, centerY, radiusPixels, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(59, 130, 246, 0.6)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = "rgba(59, 130, 246, 0.1)";
        ctx.fill();
      }

      // Draw pulsing "LIVE" indicator
      ctx.fillStyle = "#10b981";
      ctx.beginPath();
      ctx.arc(centerX - 35, centerY - 35, 10, 0, Math.PI * 2);
      ctx.fill();
      
      // Pulsing effect
      ctx.beginPath();
      ctx.arc(centerX - 35, centerY - 35, 16, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw main location marker (pin shape)
      const markerSize = 22;
      // Pin body
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - markerSize);
      ctx.lineTo(centerX + markerSize * 0.7, centerY + markerSize * 0.3);
      ctx.lineTo(centerX - markerSize * 0.7, centerY + markerSize * 0.3);
      ctx.closePath();
      ctx.fill();
      
      // Pin white border
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();
      
      // Pin center dot (white)
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(centerX, centerY - markerSize * 0.3, 5, 0, Math.PI * 2);
      ctx.fill();

      // Add "LIVE" text label
      ctx.font = "bold 14px Arial, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
      ctx.shadowBlur = 4;
      ctx.fillText("LIVE", centerX - 17, centerY - 55);
      ctx.shadowBlur = 0;

      // Add accuracy text if available
      if (accuracy && accuracy > 0) {
        const accuracyText = accuracy < 1000 
          ? `±${Math.round(accuracy)}m` 
          : `±${(accuracy / 1000).toFixed(1)}km`;
        ctx.font = "11px Arial, sans-serif";
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.fillText(accuracyText, centerX + 25, centerY + 8);
      }

      // Return as image
      const resultImg = new Image();
      resultImg.src = canvas.toDataURL("image/png");
      return resultImg;
    };

    const formatMainLocation = (fullAddress: string) => {
      const parts = fullAddress
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);

      if (parts.length >= 3) {
        return `${parts[0]}, ${parts[Math.max(parts.length - 2, 1)]}, ${parts[parts.length - 1]}`;
      }
      return fullAddress;
    };

    const formatTimestamp = (value: Date) => {
      const datePart = value.toLocaleDateString("en-GB");
      const timePart = value.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
      const offsetMinutes = -value.getTimezoneOffset();
      const sign = offsetMinutes >= 0 ? "+" : "-";
      const abs = Math.abs(offsetMinutes);
      const offsetHours = String(Math.floor(abs / 60)).padStart(2, "0");
      const offsetMins = String(abs % 60).padStart(2, "0");
      return `${datePart} ${timePart} GMT ${sign}${offsetHours}:${offsetMins}`;
    };

    const drawWrappedTextBlock = ({
      text,
      x,
      y,
      maxWidth,
      maxLines,
      fontSize,
      fontWeight,
      lineHeight,
    }: {
      text: string;
      x: number;
      y: number;
      maxWidth: number;
      maxLines: number;
      fontSize: number;
      fontWeight: 400 | 500 | 600 | 700;
      lineHeight: number;
    }) => {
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
      if (current) {
        lines.push(current);
      }

      const clipped = lines.slice(0, Math.max(1, maxLines));
      if (lines.length > clipped.length) {
        const lastIndex = clipped.length - 1;
        let lastLine = clipped[lastIndex];
        while (
          lastLine.length > 1 &&
          ctx.measureText(`${lastLine}...`).width > maxWidth
        ) {
          lastLine = lastLine.slice(0, -1);
        }
        clipped[lastIndex] = `${lastLine}...`;
      }

      clipped.forEach((line, index) => {
        ctx.fillText(line, x, y + index * lineHeight);
      });

      return y + clipped.length * lineHeight;
    };

    const capturedDate = new Date();
    const fullAddress = address || `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const overlayHeight = canvas.height * 0.24;
    const overlayY = canvas.height - overlayHeight;
    const horizontalPad = canvas.width * 0.02;
    const verticalPad = overlayHeight * 0.09;
    const mapSize = Math.min(
      overlayHeight - verticalPad * 2,
      canvas.width * 0.24
    );
    const mapX = horizontalPad;
    const mapY = overlayY + verticalPad;

    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(0, overlayY, canvas.width, overlayHeight);

    try {
      const mapImage = await loadStaticMapImage(lat, lng, accuracy ?? undefined);
      ctx.drawImage(mapImage, mapX, mapY, mapSize, mapSize);
    } catch {
      ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
      ctx.fillRect(mapX, mapY, mapSize, mapSize);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = Math.max(1, canvas.width * 0.002);
      ctx.strokeRect(mapX, mapY, mapSize, mapSize);
      ctx.beginPath();
      ctx.moveTo(mapX, mapY);
      ctx.lineTo(mapX + mapSize, mapY + mapSize);
      ctx.moveTo(mapX + mapSize, mapY);
      ctx.lineTo(mapX, mapY + mapSize);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = Math.max(1, canvas.width * 0.0025);
    ctx.strokeRect(mapX, mapY, mapSize, mapSize);

    const textX = mapX + mapSize + horizontalPad;
    const textWidth = canvas.width - textX - horizontalPad;
    const textTop = overlayY + verticalPad;
    const textHeight = overlayHeight - verticalPad * 2;

    const bodyLineHeight = textHeight / 7;
    const mainLineHeight = bodyLineHeight * 1.35;
    const gap = bodyLineHeight * 0.12;
    const mainFontSize = mainLineHeight * 0.8;
    const bodyFontSize = bodyLineHeight * 0.78;

    const mainLocation = formatMainLocation(fullAddress);
    const coordsLine = `Lat ${lat.toFixed(6)}° Long ${lng.toFixed(6)}°`;
    const timestampLine = formatTimestamp(capturedDate);
    const employeeLine = `Captured by: ${user?.fullName || "Unknown"} (${user?.employeeNo || "-"})`;

    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";

    let y = textTop;
    y = drawWrappedTextBlock({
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
    y = drawWrappedTextBlock({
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
    y = drawWrappedTextBlock({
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
    y = drawWrappedTextBlock({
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
    drawWrappedTextBlock({
      text: employeeLine,
      x: textX,
      y,
      maxWidth: textWidth,
      maxLines: 1,
      fontSize: bodyFontSize,
      fontWeight: 600,
      lineHeight: bodyLineHeight,
    });

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });

    if (!blob) {
      setCaptureError("Capture failed. Try again.");
      return;
    }

    setCapturedBlob(blob);
    setCapturePreview(canvas.toDataURL("image/jpeg", 0.92));
    setCapturedAt(capturedDate.toISOString());
  };

  const handleRetake = () => {
    setCapturePreview("");
    setCapturedBlob(null);
    setCapturedAt("");
    setCaptureError("");
    setUploadMessage("");
  };

  const handleUpload = async () => {
    setCaptureError("");
    setUploadMessage("");

    if (!capturedBlob) {
      setCaptureError("Capture an image first.");
      return;
    }
    if (!resolvedEventType) {
      setCaptureError("Event type is required.");
      setShowDetails(true);
      return;
    }
    if (lat === null || lng === null) {
      setCaptureError("GPS coordinates are required.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("eventType", resolvedEventType);
      formData.append("description", description.trim());
      formData.append("lat", String(lat));
      formData.append("lng", String(lng));
      formData.append("address", address || `${lat.toFixed(6)}, ${lng.toFixed(6)}`);
      formData.append("capturedAt", capturedAt || new Date().toISOString());
      formData.append(
        "image",
        new File([capturedBlob], `report-${Date.now()}.jpg`, { type: "image/jpeg" })
      );

      await api.post("/reports", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setUploadMessage("Report uploaded successfully.");
      setCapturedBlob(null);
      setCapturePreview("");
      setCapturedAt("");
      setDescription("");
    } catch (error) {
      if (axios.isAxiosError(error)) {
        setCaptureError(error.response?.data?.message || "Upload failed.");
      } else {
        setCaptureError("Upload failed.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const locationSummary = geoLoading
    ? "Locating..."
    : lat !== null && lng !== null
      ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
      : "GPS not ready";
  const showMiniMap = !capturePreview && lat !== null && lng !== null;

  return (
    <div className="-mx-4 space-y-4 sm:mx-0">
      <section className="overflow-hidden rounded-none border-y border-navy-300 bg-black shadow-soft sm:rounded-2xl sm:border">
        <div className="relative h-[74vh] min-h-[520px] w-full max-h-[900px] sm:h-[680px]">
          {!capturePreview ? (
            <Webcam
              ref={webcamRef}
              audio={false}
              mirrored={cameraFacing === "user"}
              screenshotFormat="image/jpeg"
              className="h-full w-full object-cover"
              videoConstraints={videoConstraints}
              onUserMedia={handleUserMedia}
              onUserMediaError={() => {
                if (cameraFacing === "environment" && strictRearCamera) {
                  setStrictRearCamera(false);
                  return;
                }
                setCameraError(
                  "Unable to access camera. Check browser permission settings."
                );
              }}
            />
          ) : (
            <img
              src={capturePreview}
              alt="Stamped capture preview"
              className="h-full w-full object-cover"
            />
          )}

          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 text-white">
            <div
              className={`max-w-[72%] rounded-full bg-black/50 px-3 py-1 text-[11px] font-medium ${
                showMiniMap ? "ml-44 sm:ml-52" : ""
              }`}
            >
              <div className="flex items-center gap-1.5">
                <LocateFixed size={12} />
                {locationSummary}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchLocation}
                className="rounded-full border border-white/40 bg-black/45 p-2 text-white"
                title="Refresh GPS"
              >
                <RefreshCw size={14} />
              </button>
              {torchSupported && !capturePreview && (
                <button
                  type="button"
                  onClick={handleToggleTorch}
                  className="rounded-full border border-white/40 bg-black/45 p-2 text-white"
                  title="Torch"
                >
                  {torchEnabled ? <ZapOff size={14} /> : <Zap size={14} />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                className="rounded-full border border-white/40 bg-black/45 p-2 text-white"
                title="Details"
              >
                <Settings2 size={14} />
              </button>
            </div>
          </div>

          <div
            className={`absolute inset-x-0 top-12 px-3 ${
              showMiniMap ? "pl-44 sm:pl-52" : ""
            }`}
          >
            <p className="rounded-lg bg-black/45 px-3 py-1.5 text-[11px] text-white/90">
              {address || "Resolving address..."}
            </p>
            {(geoError || cameraError) && (
              <p className="mt-2 rounded-lg bg-red-600/85 px-3 py-1.5 text-[11px] text-white">
                {geoError || cameraError}
              </p>
            )}
          </div>

          {showMiniMap && (
            <div className="absolute left-3 top-3 z-10 w-40 overflow-hidden rounded-xl border border-white/40 bg-white/20 opacity-80 shadow-lg backdrop-blur-[2px] sm:w-48">
              <div className="flex items-center gap-1.5 bg-black/45 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
                <MapPin size={11} />
                Live Map
              </div>
              <div className="h-24 sm:h-28">
                <MapContainer
                  key={`${lat}-${lng}`}
                  center={[lat, lng]}
                  zoom={16}
                  scrollWheelZoom
                  doubleClickZoom
                  keyboard
                  dragging
                  touchZoom
                  zoomControl
                  attributionControl={false}
                  className="h-full w-full"
                >
                  <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  <Marker position={[lat, lng]} icon={userPinpointIcon} />
                </MapContainer>
              </div>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 px-4 pb-5 pt-20">
            {!capturePreview ? (
              <>
                <div className="mb-3 text-center text-white">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-white/80">
                    {resolvedEventType || "Set event type in details"}
                  </p>
                  <p className="text-xs text-white/80">
                    {user?.fullName} ({user?.employeeNo})
                  </p>
                </div>

                <div className="flex items-center justify-center gap-8">
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    className="rounded-full border border-white/40 bg-black/50 p-3 text-white"
                    title="Switch camera"
                  >
                    <Repeat size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={handleCapture}
                    className="h-20 w-20 rounded-full border-4 border-white bg-white/20 p-1"
                    title="Capture photo"
                  >
                    <span className="block h-full w-full rounded-full bg-white" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDetails((prev) => !prev)}
                    className="rounded-full border border-white/40 bg-black/50 p-3 text-white"
                    title="Capture details"
                  >
                    <Settings2 size={18} />
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-center gap-2 text-sm text-white">
                  <CheckCircle2 size={16} className="text-emerald-300" />
                  Stamped photo ready
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/35 bg-black/45 px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    <RotateCcw size={15} />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={isUploading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <UploadCloud size={15} />
                    {isUploading ? "Uploading..." : "Upload"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {showDetails && (
        <section className="space-y-4 rounded-2xl border border-navy-200 bg-white p-4 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-navy-800">
              Capture Details
            </h2>
            <button
              type="button"
              onClick={() => setShowDetails(false)}
              className="rounded-lg border border-navy-200 px-3 py-1.5 text-xs font-medium text-navy-900"
            >
              Done
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-navy-900">
                Event Type
              </span>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full rounded-xl border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
              >
                {eventOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            {eventType === "OTHER" && (
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-navy-900">
                  Custom Event
                </span>
                <input
                  value={customEventType}
                  onChange={(e) => setCustomEventType(e.target.value)}
                  placeholder="Enter custom event"
                  className="w-full rounded-xl border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
                />
              </label>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-navy-900">
              Description (Optional)
            </span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Short incident details"
              className="w-full rounded-xl border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
            />
          </label>

          <div className="rounded-xl border border-navy-100 bg-navy-50 px-3 py-2 text-xs text-navy-900">
            <p className="font-medium">Stamp Preview Data</p>
            <p className="mt-1">Event: {resolvedEventType || "-"}</p>
            <p className="mt-1">Address: {address || "-"}</p>
            <p className="mt-1">
              Lat/Lng: {lat?.toFixed(6) ?? "-"}, {lng?.toFixed(6) ?? "-"}
            </p>
          </div>
        </section>
      )}

      {captureError && (
        <p className="mx-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 sm:mx-0">
          {captureError}
        </p>
      )}
      {uploadMessage && (
        <p className="mx-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 sm:mx-0">
          {uploadMessage}
        </p>
      )}

      <p className="mx-4 text-xs text-navy-700 sm:mx-0">
        Camera behavior depends on the phone browser and permissions. This mode
        uses native getUserMedia with rear-camera preference for a real-camera
        style experience.
      </p>
    </div>
  );
}
