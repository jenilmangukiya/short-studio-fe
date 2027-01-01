"use client";

interface PaginationProps {
  page: number;
  pageCount: number;
  disabled: boolean;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageCount, disabled, onPageChange }: PaginationProps) {
  if (pageCount <= 1) return null;
  const buttonClass =
    "rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-4 pt-2">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || page <= 1}
        className={buttonClass}
      >
        Previous
      </button>
      <span className="text-xs font-medium text-slate-600" aria-live="polite">
        Page {page} of {pageCount}
      </span>
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || page >= pageCount}
        className={buttonClass}
      >
        Next
      </button>
    </nav>
  );
}
