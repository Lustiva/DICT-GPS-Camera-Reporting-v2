import TablePageSizeControl from "./TablePageSizeControl";

type Props = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeInputId: string;
  /** Extra classes on the outer wrapper (e.g. border-t when below a table). */
  className?: string;
};

export default function AdminTablePaginationFooter({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
  pageSizeInputId,
  className = "",
}: Props) {
  if (total <= 0) return null;

  return (
    <div
      className={`flex flex-col items-stretch gap-3 rounded-xl border border-navy-200 bg-navy-50 px-3 py-3 dark:border-navy-700 dark:bg-navy-900/40 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between ${className}`}
    >
      <p className="text-center text-xs text-navy-600 dark:text-navy-400 sm:text-left">
        Showing{" "}
        <span className="font-semibold text-navy-800 dark:text-navy-200">
          {(page - 1) * pageSize + 1}
        </span>
        –
        <span className="font-semibold text-navy-800 dark:text-navy-200">
          {Math.min(page * pageSize, total)}
        </span>{" "}
        of{" "}
        <span className="font-semibold text-navy-800 dark:text-navy-200">{total}</span>
      </p>

      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
        <TablePageSizeControl
          inputId={pageSizeInputId}
          value={pageSize}
          onChange={onPageSizeChange}
        />

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-end">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-800 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
            >
              Previous
            </button>

            {totalPages <= 12 ? (
              Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => onPageChange(num)}
                  className={`min-w-[2rem] rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    page === num
                      ? "bg-navy-900 text-white dark:bg-navy-600"
                      : "border border-navy-200 bg-white text-navy-800 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
                  }`}
                >
                  {num}
                </button>
              ))
            ) : (
              <span className="px-2 text-xs font-medium text-navy-700 dark:text-navy-300">
                Page {page} / {totalPages}
              </span>
            )}

            <button
              type="button"
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-800 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
