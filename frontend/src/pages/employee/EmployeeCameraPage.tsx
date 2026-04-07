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

    const bodyLineHeight = textHeight / 8;
    const mainLineHeight = bodyLineHeight * 1.35;
    const gap = bodyLineHeight * 0.12;
    const mainFontSize = mainLineHeight * 0.8;
    const bodyFontSize = bodyLineHeight * 0.78;

    const mainLocation = formatMainLocation(fullAddress);
    const projectLine = `Project: ${projectName}`;
    const coordsLine = `Lat ${lat.toFixed(6)}° Long ${lng.toFixed(6)}°`;
    const timestampLine = formatTimestamp(capturedDate);
    const employeeLine = `Captured by: ${user?.fullName || "Unknown"} (${user?.employeeNo || "-"})`;

    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";

    let y = textTop;

    // Draw Project Name
    ctx.fillStyle = "#FACC15";
    y = drawWrappedTextBlock({
      text: projectLine,
      x: textX,
      y,
      maxWidth: textWidth,
      maxLines: 1,
      fontSize: bodyFontSize,
      fontWeight: 700,
      lineHeight: bodyLineHeight,
    });
    y += gap;
    ctx.fillStyle = "#ffffff";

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
    <div className="flex min-h-0 min-w-0 flex-1 w-full flex-col overflow-hidden bg-black pb-12 md:pb-14">
      {/* STATE 1: LIVE CAMERA - Only render when NOT in preview mode */}
      {!capturePreview && (
        <div className="employee-camera-root relative min-h-0 min-w-0 flex-1 w-full overflow-hidden bg-black rounded-3xl md:rounded-[2.5rem] md:m-4 md:shadow-2xl md:border md:border-white/10">
          <Webcam
            ref={webcamRef}
            audio={false}
            mirrored={cameraFacing === "user"}
            screenshotFormat="image/jpeg"
            className="absolute inset-0 h-full w-full min-h-full min-w-full object-cover"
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

          {/* Top gradient overlay */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/80 via-black/40 to-transparent" />
          {/* Bottom gradient overlay */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />

          {/* Camera Shutter Flash Animation */}
          <div
            className={`absolute inset-0 z-50 pointer-events-none bg-white transition-opacity duration-150 ease-out ${
              isFlashing ? "opacity-100" : "opacity-0"
            }`}
          />

          {/* Auto-Upload Notification Toast */}
          {showAutoUploadToast && isAutoSendReportEnabled && (
            <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 animate-fade-in-up">
              <div className="flex items-center gap-3 bg-black/60 backdrop-blur-xl text-white px-5 py-3 rounded-full shadow-glass border border-white/20">
                <Loader2 size={16} className="animate-spin text-brand-400" />
                <span className="text-sm font-medium tracking-wide">Saving photo...</span>
              </div>
            </div>
          )}

          {/* Top Left Container - Map and Address side by side */}
          {showMiniMap && lat !== null && lng !== null && (
            <div className="absolute top-4 left-4 right-4 z-10 flex flex-row items-start gap-3 sm:top-6 sm:left-6 sm:right-auto">
              {/* Live Mini Map - Left side */}
              <div className="w-32 h-24 shrink-0 rounded-2xl overflow-hidden border border-white/20 shadow-glass bg-black/40 backdrop-blur-md transition-transform hover:scale-105">
                <div className="flex items-center gap-1.5 bg-black/40 px-3 py-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-white/90 backdrop-blur-md">
                  <MapPin size={10} className="text-accent-cyan" />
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
              <div className="min-w-0 flex-1 bg-black/40 text-white px-4 py-3 rounded-2xl text-[10px] backdrop-blur-md shadow-glass border border-white/10">
                {/* Latitude & Longitude */}
                <p className="font-mono text-[10px] text-accent-cyan/90 tracking-wider">
                  {lat?.toFixed(6)}° N, {lng?.toFixed(6)}° E
                </p>
                {/* Time & Date */}
                <p className="text-[10px] font-medium text-white/60 mt-1 uppercase tracking-wider">
                  {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })} • {new Date().toLocaleDateString('en-GB')}
                </p>
                {/* Full Address - wraps within panel */}
                <p className="break-words font-medium text-white/90 text-xs mt-2 leading-relaxed">
                  {displayAddress}
                </p>
                {(geoError || cameraError) && (
                  <p className="mt-2 rounded-lg bg-red-500/20 px-2 py-1 text-[10px] text-red-200 border border-red-500/30">
                    {geoError || cameraError}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Bottom Controls - iOS Style */}
          <div className="absolute inset-x-0 bottom-6 md:bottom-8 px-6 z-10">
            <div className="flex flex-col items-center gap-6">
              <div className="text-center">
                <span className="inline-flex items-center rounded-full bg-black/40 px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand-400 backdrop-blur-md border border-white/10">
                  {projectName}
                </span>
                <p className="text-xs font-medium text-white/60 mt-2 tracking-wide">
                  {user?.fullName} • {user?.employeeNo}
                </p>
              </div>

              <div className="flex w-full max-w-sm items-center justify-between px-4">
                {/* Switch Camera Button */}
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition-all hover:bg-white/20 hover:scale-110 active:scale-95 border border-white/10"
                  title="Switch camera"
                >
                  <Repeat size={20} />
                </button>

                {/* Shutter Button */}
                <button
                  type="button"
                  onClick={handleCapture}
                  className="group relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/80 bg-transparent transition-transform active:scale-95"
                  title="Capture photo"
                >
                  <span className="absolute h-[4.25rem] w-[4.25rem] rounded-full bg-white transition-transform group-hover:scale-95 group-active:scale-90" />
                </button>

                {/* Empty spacer to balance flex-between */}
                <div className="h-12 w-12" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STATE 2: CAPTURED PREVIEW - FULL ORIENTATION-AWARE LAYOUT */}
      {capturePreview && (
        /* Main Preview Wrapper */
        <div className="flex flex-1 w-full min-h-0 flex-col overflow-hidden bg-black landscape:flex-row md:flex-row md:p-4 gap-4">
          {/* Image */}
          <div className="flex min-h-[28vh] min-w-0 flex-1 items-center justify-center bg-black relative rounded-3xl overflow-hidden md:border md:border-white/10 md:shadow-2xl">
            <img
              src={capturePreview}
              alt="Stamped capture preview"
              className="h-full w-full object-contain"
            />
          </div>

          {/* Panel: scrollable details + buttons */}
          <div className="flex max-h-[55vh] min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-t-3xl bg-surface-900 landscape:max-h-none landscape:w-80 landscape:rounded-3xl md:max-h-none md:w-96 md:rounded-3xl md:border md:border-white/10">
            {/* Scrollable details */}
            <div className="min-h-0 flex-1 overflow-y-auto p-6 text-sm text-white">
              <div className="flex items-center gap-3 mb-6">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                  <CheckCircle2 size={18} />
                </div>
                <span className="font-display text-lg font-semibold text-white">Photo Ready</span>
              </div>
              
              <div className="space-y-4 rounded-2xl bg-white/5 p-5 border border-white/5">
                <div>
                  <p className="text-[10px] font-bold text-surface-400 uppercase tracking-widest mb-1">Project</p>
                  <p className="font-medium text-brand-400">{projectName}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-surface-400 uppercase tracking-widest mb-1">Location</p>
                  <p className="text-sm text-white/90 leading-relaxed">{address || `${lat?.toFixed(6)}, ${lng?.toFixed(6)}`}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[10px] font-bold text-surface-400 uppercase tracking-widest mb-1">Latitude</p>
                    <p className="text-sm font-mono text-white/80">{lat?.toFixed(6)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-surface-400 uppercase tracking-widest mb-1">Longitude</p>
                    <p className="text-sm font-mono text-white/80">{lng?.toFixed(6)}</p>
                  </div>
                </div>
                {capturedAt && (
                  <div>
                    <p className="text-[10px] font-bold text-surface-400 uppercase tracking-widest mb-1">Captured</p>
                    <p className="text-sm text-white/90">{new Date(capturedAt).toLocaleString()}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Retake / Upload */}
            <div className="mt-auto shrink-0 flex flex-col gap-3 bg-surface-900/80 backdrop-blur-md p-6 border-t border-white/5">
              {isAutoSendReportEnabled ? (
                /* FLOW B: AUTO SEND REPORT IS ON */
                captureError ? (
                  <div className="flex flex-col items-center justify-center gap-4">
                    <p className="text-sm font-medium text-red-400 text-center bg-red-400/10 px-4 py-2 rounded-lg border border-red-400/20">
                      Upload failed: {captureError}
                    </p>
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-surface-800 px-4 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-surface-700"
                    >
                      <RotateCcw size={18} />
                      Retake Photo
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-4 py-2">
                    <div className="relative flex h-12 w-12 items-center justify-center">
                      <div className="absolute inset-0 rounded-full border-4 border-surface-700"></div>
                      <div className="absolute inset-0 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-semibold text-white">
                        Uploading automatically...
                      </p>
                      <p className="text-xs text-surface-400 mt-1">
                        Please wait while we save your report
                      </p>
                    </div>
                  </div>
                )
              ) : (
                /* FLOW A: AUTO SEND REPORT IS OFF */
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-surface-800 px-4 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-surface-700"
                  >
                    <RotateCcw size={18} />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={isUploading}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3.5 text-sm font-semibold text-white transition-all hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-60 shadow-glow"
                  >
                    <UploadCloud size={18} />
                    {isUploading ? "Uploading..." : "Upload"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {captureError && (
        <div className="absolute top-4 left-4 right-4 z-50 animate-fade-in-up">
          <p className="rounded-xl border border-red-500/30 bg-red-500/10 backdrop-blur-md px-4 py-3 text-sm font-medium text-red-200 shadow-glass">
            {captureError}
          </p>
        </div>
      )}
      {uploadMessage && (
        <div className="absolute top-4 left-4 right-4 z-50 animate-fade-in-up">
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 backdrop-blur-md px-4 py-3 text-sm font-medium text-emerald-200 shadow-glass">
            {uploadMessage}
          </p>
        </div>
      )}
    </div>
  );
}
