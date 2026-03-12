import axios from "axios";
import {
  CheckCircle2,
  Loader2,
  MapPin,
  Repeat,
  RotateCcw,
  UploadCloud,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import Webcam from "react-webcam";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { api } from "../../lib/api";
import { userPinpointIcon } from "../../lib/mapIcons";

type CameraFacing = "environment" | "user";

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
  const { autoSendReport: isAutoSendReportEnabled } = useTheme();

  const [cameraFacing, setCameraFacing] = useState<CameraFacing>("environment");
  const [strictRearCamera, setStrictRearCamera] = useState(true);
  const [cameraError, setCameraError] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [captureError, setCaptureError] = useState("");
  const [capturePreview, setCapturePreview] = useState("");
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedAt, setCapturedAt] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [autoUploadAttempted, setAutoUploadAttempted] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [showAutoUploadToast, setShowAutoUploadToast] = useState(false);

  // Get project name from user profile (assigned by admin)
  const projectName = user?.projects || 'No Active Project';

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

  const fetchLocation = (_userInitiated: boolean = false) => {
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

  const handleUserMedia = () => {
    setCameraError("");
  };

  const handleSwitchCamera = () => {
    setCaptureError("");
    setCameraError("");
    setCameraFacing((prev) => {
      const next = prev === "environment" ? "user" : "environment";
      setStrictRearCamera(next === "environment");
      return next;
    });
  };

  const handleCapture = async () => {
    setCaptureError("");
    setUploadMessage("");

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
      const zoom = 19;
      const n = Math.pow(2, zoom);
      const xTileExact = ((longitude + 180) / 360) * n;
      const latRad = (latitude * Math.PI) / 180;
      const yTileExact = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

      const tileX = Math.floor(xTileExact);
      const tileY = Math.floor(yTileExact);

      // Calculate exact pixel offset within the center tile (256x256)
      const tileSize = 256;
      const offsetX = (xTileExact - tileX) * tileSize;
      const offsetY = (yTileExact - tileY) * tileSize;

      // Load 3x3 grid of tiles around center
      const gridSize = 3;
      const mapCanvas = document.createElement("canvas");
      mapCanvas.width = tileSize * gridSize;
      mapCanvas.height = tileSize * gridSize;
      const ctx = mapCanvas.getContext("2d");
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

      // The center tile is at (tileSize, tileSize) in the canvas (grid index 1,1)
      // So the exact user position relative to the canvas origin is:
      // (1 * tileSize) + offsetX
      const centerX = tileSize + offsetX;
      const centerY = tileSize + offsetY;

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

      // --- MAP MARKER IMPLEMENTATION ---
      // Drawing a high-contrast red pinpoint with white border
      
      // 1. Drop shadow for better lift
      ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;

      // 2. The Pin Shape (Teardrop)
      const pinSize = 40; // Height of the pin
      const pinWidth = 26; // Width of the top circle
      
      // Save context state before transformations
      ctx.save();
      // Move origin to the exact location
      ctx.translate(centerX, centerY);
      
      // Draw the main pin body (Teardrop shape pointing down to 0,0)
      ctx.beginPath();
      // Start at the tip (bottom)
      ctx.moveTo(0, 0); 
      // Curve up to the left
      ctx.quadraticCurveTo(-pinWidth/2, -pinSize * 0.5, -pinWidth/2, -pinSize * 0.75);
      // Arc for the top circle
      ctx.arc(0, -pinSize * 0.75, pinWidth/2, Math.PI, 0); 
      // Curve down to the right back to tip
      ctx.quadraticCurveTo(pinWidth/2, -pinSize * 0.5, 0, 0);
      ctx.closePath();
      
      // Fill with bright red
      ctx.fillStyle = "#FF4444"; 
      ctx.fill();
      
      // White border (stroke)
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 3;
      ctx.stroke();
      
      // 3. Inner white circle (donut hole effect)
      ctx.beginPath();
      ctx.arc(0, -pinSize * 0.75, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      
      // Restore context to remove translation
      ctx.restore();
      
      // Reset shadow
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // Add accuracy text if available
      if (accuracy && accuracy > 0) {
        const accuracyText = accuracy < 1000 
          ? `±${Math.round(accuracy)}m` 
          : `±${(accuracy / 1000).toFixed(1)}km`;
        
        // Text background for readability
        ctx.font = "bold 12px Arial, sans-serif";
        const textMetrics = ctx.measureText(accuracyText);
        const textW = textMetrics.width;
        
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
        ctx.beginPath();
        // Use rect if roundRect is not supported in some environments, but roundRect is standard now
        if (ctx.roundRect) {
            ctx.roundRect(centerX - textW/2 - 6, centerY + 10, textW + 12, 20, 4);
        } else {
            ctx.rect(centerX - textW/2 - 6, centerY + 10, textW + 12, 20);
        }
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(accuracyText, centerX, centerY + 20);
        
        // Reset text alignment
        ctx.textAlign = "start";
        ctx.textBaseline = "alphabetic";
      }

      // Return as image - wait for it to fully load before returning
      return new Promise<HTMLImageElement>((resolve) => {
        const resultImg = new Image();
        resultImg.onload = () => resolve(resultImg);
        resultImg.src = mapCanvas.toDataURL("image/png");
      });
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
      canvas.width * 0.30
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

    // Trigger camera shutter flash animation
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 200);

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
    setAutoUploadAttempted(false);
    setShowAutoUploadToast(false);
  };

  const handleUpload = async () => {
    setCaptureError("");
    setUploadMessage("");

    if (!capturedBlob) {
      setCaptureError("Capture an image first.");
      return;
    }
    if (lat === null || lng === null) {
      setCaptureError("GPS coordinates are required.");
      return;
    }

    // Show auto-upload notification toast when upload starts
    if (isAutoSendReportEnabled && !capturePreview) {
      setShowAutoUploadToast(true);
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("projectName", projectName);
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
      setAutoUploadAttempted(false);
      setShowAutoUploadToast(false);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        setCaptureError(error.response?.data?.message || "Upload failed.");
      } else {
        setCaptureError("Upload failed.");
      }
      setShowAutoUploadToast(false);
    } finally {
      setIsUploading(false);
    }
  };

  const showMiniMap = !capturePreview && lat !== null && lng !== null;

  // AUTO SEND REPORT: Automatically trigger upload when a photo is captured (if enabled)
  // Uses autoUploadAttempted to prevent infinite loops if upload fails
  useEffect(() => {
    if (isAutoSendReportEnabled && capturedBlob && !isUploading && !autoUploadAttempted) {
      setAutoUploadAttempted(true);
      handleUpload();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capturedBlob, isAutoSendReportEnabled, isUploading, autoUploadAttempted]);

  // Calculate display address for overlay
  const displayAddress = address || (geoLoading ? "Resolving address..." : lat !== null ? `${lat.toFixed(6)}, ${lng?.toFixed(6)}` : "GPS not ready");

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-slate-50">
      {/* STATE 1: LIVE CAMERA or STATE 2: CAPTURED PREVIEW */}
      <div className="flex-1 relative w-full h-full min-h-0 bg-black flex items-center justify-center">
        {!capturePreview ? (
          /* LIVE CAMERA */
          <Webcam
            ref={webcamRef}
            audio={false}
            mirrored={cameraFacing === "user"}
            screenshotFormat="image/jpeg"
            className="w-full h-full object-cover md:object-contain md:max-h-full"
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
          /* CAPTURED PREVIEW - TOP SECTION (The Photo) */
          <img
            src={capturePreview}
            alt="Stamped capture preview"
            className="max-h-full w-auto object-contain"
          />
        )}

        {/* Top gradient overlay - covers entire camera area */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />
        {/* Bottom gradient overlay - covers entire camera area */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

        {/* Camera Shutter Flash Animation */}
        <div
          className={`absolute inset-0 z-50 pointer-events-none bg-white transition-opacity duration-200 ease-in-out ${
            isFlashing ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Auto-Upload Notification Toast */}
        {showAutoUploadToast && isAutoSendReportEnabled && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex items-center gap-2 bg-black/80 backdrop-blur-sm text-white px-4 py-2 rounded-full shadow-lg border border-white/20">
              <Loader2 size={14} className="animate-spin text-blue-400" />
              <span className="text-sm font-medium">Photo captured & saving...</span>
            </div>
          </div>
        )}

        {/* Top Left Container - Map and Address side by side */}
        {showMiniMap && lat !== null && lng !== null && (
          <div className="absolute top-3 left-3 right-3 z-10 flex flex-row items-start gap-2 sm:top-4 sm:left-4 sm:right-auto">
            {/* Live Mini Map - Left side */}
            <div className="w-32 h-24 shrink-0 rounded-lg overflow-hidden border border-white/30 shadow-lg bg-black/50">
              <div className="flex items-center gap-1 bg-black/45 px-2 py-0.5 text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.1em] text-white">
                <MapPin size={9} />
                Live Map
              </div>
              <div className="h-20 sm:h-24">
              <MapContainer
                key={`${lat}-${lng}`}
                center={[lat, lng]}
                zoom={17}
                minZoom={13}
                maxZoom={19}
                scrollWheelZoom={true}
                doubleClickZoom={true}
                keyboard={true}
                dragging={true}
                touchZoom={true}
                zoomControl={false}
                attributionControl={false}
                className="h-full w-full"
              >
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <Marker position={[lat, lng]} icon={userPinpointIcon} />
              </MapContainer>
              </div>
            </div>

            {/* Address Display - right of map */}
            <div className="min-w-0 flex-1 bg-black/70 text-white px-3 py-2 rounded-lg text-[10px] backdrop-blur-sm shadow-lg">
              {/* Latitude & Longitude */}
              <p className="font-mono text-[9px] text-blue-300">
                Lat {lat?.toFixed(6)}° Long {lng?.toFixed(6)}°
              </p>
              {/* Time & Date */}
              <p className="text-[9px] text-gray-300 mt-0.5">
                {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })} - {new Date().toLocaleDateString('en-GB')}
              </p>
              {/* Full Address - wraps within panel */}
              <p className="break-words font-medium text-white text-xs mt-1">
                {displayAddress}
              </p>
              {(geoError || cameraError) && (
                <p className="mt-1 rounded bg-red-600/85 px-2 py-1 text-[9px] text-white">
                  {geoError || cameraError}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Bottom Controls - Shows different UI for Live vs Captured */}
        <div className="absolute inset-x-0 bottom-12 md:bottom-14 px-4 pb-4 pt-16 z-10">
          {!capturePreview ? (
            /* LIVE CAMERA CONTROLS */
            <div className="space-y-3">
              <div className="text-center text-white">
                <p className="text-xs font-semibold text-yellow-400 uppercase tracking-[0.14em]">
                  {projectName}
                </p>
                <p className="text-xs text-white/70 mt-1">
                  {user?.fullName} ({user?.employeeNo})
                </p>
              </div>

              <div className="flex items-center justify-center gap-8">
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="rounded-full border border-white/40 bg-black/50 p-3 text-white hover:bg-black/60"
                  title="Switch camera"
                >
                  <Repeat size={20} />
                </button>

                <button
                  type="button"
                  onClick={handleCapture}
                  className="h-20 w-20 rounded-full border-4 border-white bg-white/20 p-1 shadow-lg"
                  title="Capture photo"
                >
                  <span className="block h-full w-full rounded-full bg-white" />
                </button>

                <div className="w-11" /> {/* Spacer to balance the layout */}
              </div>
            </div>
          ) : (
            /* CAPTURED PREVIEW CONTROLS - Already showing the photo above */
            null
          )}
        </div>
      </div>

      {/* STATE 2: CAPTURED PREVIEW - FULL ORIENTATION-AWARE LAYOUT */}
      {capturePreview && (
        /* Main Preview Wrapper - stacks vertical by default, side-by-side in landscape/md */
        <div className="w-full h-full bg-black overflow-hidden flex flex-col landscape:flex-row md:flex-row">
          {/* Image Container (Top / Left) */}
          <div className="flex-1 min-h-0 min-w-0 flex items-center justify-center bg-gray-900 relative">
            <img
              src={capturePreview}
              alt="Stamped capture preview"
              className="max-w-full max-h-full object-contain"
            />
            
            {/* Watermark Stamp Overlay - positioned at bottom of image */}
            <div className="absolute bottom-2 left-2 right-2 flex items-stretch gap-2 z-20">
              {/* Left Side - Map Inset */}
              <div className="w-[200px] h-[200px] shrink-0 overflow-hidden rounded-sm border-[1px] border-white/40 shadow-md bg-black">
                {lat !== null && lng !== null && (
                  <div className="relative w-full h-full">
                    <img
                      src={`https://tile.openstreetmap.org/19/${Math.floor(((lng + 180) / 360) * Math.pow(2, 19))}/${Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * Math.pow(2, 19))}.png`}
                      alt="Map preview"
                      className="w-full h-full object-cover"
                      crossOrigin="anonymous"
                    />
                    {/* Red Location Pin */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                      <div className="relative">
                        {/* Pin body */}
                        <div className="w-6 h-6 rounded-full bg-red-500 border-2 border-white shadow-md" />
                        {/* Pin center dot */}
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white" />
                      </div>
                    </div>
                  </div>
                )}
              </div>
              
              {/* Right Side - Data Block */}
              <div className="flex-1 bg-black/60 text-white p-2 rounded-sm backdrop-blur-sm flex flex-col justify-center shadow-md">
                <div className="whitespace-normal break-words">
                  {/* Project Name */}
                  <div className="font-bold text-sm text-yellow-400">
                    Project: {projectName}
                  </div>
                  {/* Main Title - City/Region */}
                  <p className="text-base md:text-lg font-medium leading-tight mb-1 mt-1">
                    {address ? address.split(',').slice(0, 2).join(', ').trim() : 'Unknown Location'}
                  </p>
                  {/* Full Address */}
                  <p className="text-[10px] md:text-xs text-gray-200 leading-tight">
                    {address || 'No address available'}
                  </p>
                  {/* Coordinates */}
                  <p className="text-[10px] md:text-xs text-gray-200 leading-tight mt-1">
                    Lat {lat?.toFixed(6)}° Long {lng?.toFixed(6)}°
                  </p>
                  {/* Timestamp */}
                  <p className="text-[10px] md:text-xs text-gray-200 leading-tight">
                    {capturedAt ? new Date(capturedAt).toLocaleString() : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Side/Bottom Panel (Stamp + Controls) - bottom in portrait, right in landscape */}
          <div className="shrink-0 flex flex-col bg-gray-900 w-full landscape:w-80 md:w-96 border-t landscape:border-t-0 landscape:border-l border-gray-700 overflow-y-auto max-h-full">
            {/* Top part (Data) */}
            <div className="p-4 text-sm text-white">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 size={16} className="text-emerald-400" />
                <span className="font-medium text-emerald-300">Stamped photo ready</span>
              </div>
              <div className="space-y-2 text-white/90">
                <div>
                  <p className="text-xs text-white/50 uppercase tracking-wider">Project</p>
                  <p className="font-medium text-yellow-400">{projectName}</p>
                </div>
                <div>
                  <p className="text-xs text-white/50 uppercase tracking-wider">Location</p>
                  <p className="text-xs">{address || `${lat?.toFixed(6)}, ${lng?.toFixed(6)}`}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-xs text-white/50 uppercase tracking-wider">Latitude</p>
                    <p className="text-xs font-mono">{lat?.toFixed(6)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-white/50 uppercase tracking-wider">Longitude</p>
                    <p className="text-xs font-mono">{lng?.toFixed(6)}</p>
                  </div>
                </div>
                {capturedAt && (
                  <div>
                    <p className="text-xs text-white/50 uppercase tracking-wider">Captured</p>
                    <p className="text-xs">{new Date(capturedAt).toLocaleString()}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom part (Controls) - Conditionally render based on Auto Capture setting */}
            <div className="p-4 mt-auto flex flex-col gap-3 bg-black">
              {isAutoSendReportEnabled ? (
                /* FLOW B: AUTO SEND REPORT IS ON - Show loading spinner or error recovery */
                captureError ? (
                  /* Auto-capture failed - show error with retry option */
                  <div className="flex flex-col items-center justify-center gap-3 py-4">
                    <p className="text-sm font-medium text-red-400 text-center">
                      Upload failed: {captureError}
                    </p>
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-gray-800 px-4 py-3 text-sm font-semibold text-white hover:bg-gray-700"
                    >
                      <RotateCcw size={16} />
                      Retake Photo
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 py-4">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
                    <p className="text-sm font-medium text-blue-400">
                      Uploading automatically...
                    </p>
                    <p className="text-xs text-gray-400">
                      Photo will be uploaded and camera will reset
                    </p>
                  </div>
                )
              ) : (
                /* FLOW A: AUTO SEND REPORT IS OFF - Show manual Retake and Upload buttons */
                <>
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-gray-800 px-4 py-3 text-sm font-semibold text-white hover:bg-gray-700"
                  >
                    <RotateCcw size={16} />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={isUploading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <UploadCloud size={16} />
                    {isUploading ? "Uploading..." : "Upload"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {captureError && (
        <p className="mx-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-3 py-2 text-sm text-red-700 dark:text-red-400 sm:mx-0">
          {captureError}
        </p>
      )}
      {uploadMessage && (
        <p className="mx-4 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/30 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-400 sm:mx-0">
          {uploadMessage}
        </p>
      )}
    </div>
  );
}
