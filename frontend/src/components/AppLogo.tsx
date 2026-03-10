import { useState } from "react";

interface AppLogoProps {
  className?: string;
  imageClassName?: string;
  showLabel?: boolean;
  labelClassName?: string;
}

export default function AppLogo({
  className = "",
  imageClassName = "",
  showLabel = true,
  labelClassName = "",
}: AppLogoProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {!imageError ? (
        <img
          src="/dict-logo.png"
          alt="DICT Logo"
          onError={() => setImageError(true)}
          className={`h-12 w-auto object-contain ${imageClassName}`}
        />
      ) : (
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white ${imageClassName}`}
        >
          DICT
        </div>
      )}
      {showLabel && (
        <div className={`leading-tight ${labelClassName}`}>
          <p className="text-base font-semibold">DICT GPS Camera</p>
          <p className="text-xs opacity-80">Reporting System</p>
        </div>
      )}
    </div>
  );
}
