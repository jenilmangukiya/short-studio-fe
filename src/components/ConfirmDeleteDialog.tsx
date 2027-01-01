"use client";

import { formatErrorMessage } from "@/lib/api";

interface ConfirmDeleteDialogProps {
  title: string;
  /** Name of the thing that will be deleted */
  name: string;
  text: string;
  confirmLabel: string;
  isDeleting: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDeleteDialog({
  title,
  name,
  text,
  confirmLabel,
  isDeleting,
  error,
  onConfirm,
  onClose,
}: ConfirmDeleteDialogProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !isDeleting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <h3 id="confirm-delete-title" className="text-lg font-bold text-slate-900">
          {title}
        </h3>
        <p className="break-words text-sm font-semibold text-slate-900">&ldquo;{name}&rdquo;</p>
        <p className="text-sm leading-relaxed text-slate-600">
          {text} This cannot be undone.
        </p>

        {Boolean(error) && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {formatErrorMessage(error)}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            disabled={isDeleting}
            className="cursor-pointer rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="cursor-pointer rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-50"
          >
            {isDeleting ? "Deleting..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
