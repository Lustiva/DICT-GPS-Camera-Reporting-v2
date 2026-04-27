import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Props = {
  icon: LucideIcon;
  /** Tailwind classes for the icon tile background (gradient). */
  iconBoxClassName: string;
  title: string;
  description: string;
  /** Optional right-side content (e.g. count badge). */
  endSlot?: ReactNode;
  className?: string;
};

/**
 * Page title strip: 4×1 CSS grid (one row — icon in the first track, title block spans the other three).
 * Slightly larger type than the previous compact headers.
 */
export default function AdminPageTitleBanner({
  icon: Icon,
  iconBoxClassName,
  title,
  description,
  endSlot,
  className = "",
}: Props) {
  return (
    <div
      className={`flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${className}`.trim()}
    >
      <div className="grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] grid-rows-1 items-center gap-x-4 gap-y-0">
        <div
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-md sm:h-16 sm:w-16 ${iconBoxClassName}`}
        >
          <Icon className="h-7 w-7 text-white sm:h-8 sm:w-8" strokeWidth={2} aria-hidden />
        </div>
        <div className="col-span-3 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-navy-950 dark:text-white sm:text-3xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-sm text-navy-600 dark:text-navy-300 sm:text-base">{description}</p>
          ) : null}
        </div>
      </div>
      {endSlot ? <div className="shrink-0 self-start sm:self-center">{endSlot}</div> : null}
    </div>
  );
}
