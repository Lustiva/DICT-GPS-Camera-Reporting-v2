interface ScannedLogoProps {
  src?: string;
  size?: number;
  className?: string;
}

export default function ScannedLogo({
  src = "/dict-logo.png",
  size = 128,
  className = "",
}: ScannedLogoProps) {
  return (
    <div
      className={`relative inline-block overflow-hidden ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={src}
        alt="DICT Logo"
        className="h-full w-full object-contain"
      />

      {/* Scanner: laser line + trailing glow, sweeps top to bottom */}
      <div className="pointer-events-none absolute left-0 w-full animate-laserScan">
        {/* Glow trail — fades upward from the line */}
        <div className="h-14 w-full bg-gradient-to-t from-cyan-400/35 to-transparent" />
        {/* Laser line */}
        <div
          className="h-[2px] w-full bg-cyan-400"
          style={{
            boxShadow:
              "0 0 8px 2px rgba(34,211,238,0.7), 0 0 20px 4px rgba(34,211,238,0.35)",
          }}
        />
      </div>
    </div>
  );
}
