"use client";

import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, formatErrorMessage } from "@/lib/api";
import {
  type VideoDetail,
  type VisualStyleId,
} from "@/lib/types";
import {
  getVideoEffectiveStyleId,
  invalidateVideoStyleQueries,
} from "@/lib/visual-style-ui";
import { VisualStyleSelector } from "@/components/VisualStyleSelector";

export interface ChangeVisualStyleModalProps {
  video: VideoDetail;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (updatedVideo: VideoDetail) => void;
}

export function ChangeVisualStyleModal(props: ChangeVisualStyleModalProps) {
  if (!props.isOpen) return null;
  return (
    <ChangeVisualStyleModalDialog
      key={`${props.video.id}-${props.video.visual_style_id || "legacy"}`}
      {...props}
    />
  );
}

function ChangeVisualStyleModalDialog({
  video,
  onClose,
  onSuccess,
}: ChangeVisualStyleModalProps) {
  const queryClient = useQueryClient();

  const currentEffectiveStyleId = getVideoEffectiveStyleId(video);

  const [selectedStyleId, setSelectedStyleId] = useState<VisualStyleId>(currentEffectiveStyleId);
  const [modalError, setModalError] = useState<string | null>(null);

  const updateStyleMutation = useMutation({
    mutationFn: (newStyleId: VisualStyleId) =>
      api.videos.updateVisualStyle(video.id, newStyleId),
    onSuccess: async (updatedVideo) => {
      // Immediately update video cache with updatedVideo so UI steps synchronously update
      queryClient.setQueryData(["video", video.id], updatedVideo);

      // Cleanly cancel, evict stale image queries, and invalidate video/channel queries
      await invalidateVideoStyleQueries(queryClient, video.id, video.channel_id);
      onSuccess?.(updatedVideo);
      onClose();
    },
    onError: (err) => {
      setModalError(formatErrorMessage(err));
    },
  });

  const isCurrentSelection = selectedStyleId === currentEffectiveStyleId;
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isCurrentSelection || updateStyleMutation.isPending) {
      return;
    }
    setModalError(null);
    updateStyleMutation.mutate(selectedStyleId);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-visual-style-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-5">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🎨</span>
            <div>
              <h3
                id="change-visual-style-title"
                className="text-base font-bold text-slate-900"
              >
                Change style
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={updateStyleMutation.isPending}
            className="text-slate-400 hover:text-slate-600 text-lg cursor-pointer leading-none p-1 disabled:opacity-50"
            aria-label="Close modal"
          >
            &times;
          </button>
        </div>

        {/* Action Error Alert */}
        {modalError && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <span>⚠️</span>
              <span>The style could not be changed</span>
            </p>
            <p className="text-red-600">{modalError}</p>
          </div>
        )}

        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          If this video already has images, they and the finished video will need to be made again. Your story and
          voiceover stay.
        </p>

        {/* Visual Style Preset Selector */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <VisualStyleSelector
            value={selectedStyleId}
            onChange={setSelectedStyleId}
            label="Pick a new look"
            disabled={updateStyleMutation.isPending}
          />

          {/* Modal Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={updateStyleMutation.isPending}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isCurrentSelection || updateStyleMutation.isPending}
              className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs flex items-center gap-2"
            >
              {updateStyleMutation.isPending ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Changing...</span>
                </>
              ) : (
                <span>Change style</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
