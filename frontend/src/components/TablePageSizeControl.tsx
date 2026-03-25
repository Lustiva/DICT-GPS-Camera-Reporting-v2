import { useEffect, useState } from "react";
import {
  clampTablePageSize,
  MAX_TABLE_PAGE_SIZE,
  MIN_TABLE_PAGE_SIZE,
} from "../lib/tablePageSize";

type Props = {
  value: number;
  onChange: (next: number) => void;
  inputId: string;
};

export default function TablePageSizeControl({ value, onChange, inputId }: Props) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const apply = () => {
    const parsed = parseInt(draft.trim(), 10);
    const next = clampTablePageSize(Number.isNaN(parsed) ? value : parsed);
    setDraft(String(next));
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label
        htmlFor={inputId}
        className="whitespace-nowrap text-xs text-navy-600 dark:text-navy-400"
      >
        Rows per page
      </label>
      <input
        id={inputId}
        type="number"
        min={MIN_TABLE_PAGE_SIZE}
        max={MAX_TABLE_PAGE_SIZE}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
            apply();
          }
        }}
        className="w-[4.25rem] rounded-lg border border-navy-200 bg-white px-2 py-1.5 text-center text-xs font-medium text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-100 dark:focus:border-navy-500"
        aria-label="Number of rows per page"
      />
      <span className="text-[10px] text-navy-500 dark:text-navy-500">
        ({MIN_TABLE_PAGE_SIZE}–{MAX_TABLE_PAGE_SIZE})
      </span>
    </div>
  );
}
