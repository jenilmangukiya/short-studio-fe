"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, formatErrorMessage } from "@/lib/api";
import {
  DURATION_PRESETS,
  MAX_VIDEO_DURATION_SECONDS,
  MIN_VIDEO_DURATION_SECONDS,
  type VideoCreate,
  type VisualStyleId,
} from "@/lib/types";
import { formatDurationChoice, getCreateVideoHint } from "@/lib/create-video";
import { VisualStyleSelector } from "@/components/VisualStyleSelector";

const FIELD_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50";

interface CreateVideoDialogProps {
  channelId: string;
  onClose: () => void;
}

export function CreateVideoDialog({ channelId, onClose }: CreateVideoDialogProps) {
  const queryClient = useQueryClient();
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [styleId, setStyleId] = useState<VisualStyleId | null>(null);
  // null lets the AI choose
  const [seconds, setSeconds] = useState<number | null>(null);
  const [isOtherLength, setIsOtherLength] = useState(false);

  const createMutation = useMutation({
    mutationFn: (video: VideoCreate) => api.videos.create(channelId, video),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["channel", channelId, "videos"] });
      onClose();
    },
  });

  const isSaving = createMutation.isPending;
  const hint = getCreateVideoHint({ topic, styleId, seconds });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (hint || !styleId || isSaving) return;
    createMutation.mutate({
      topic: topic.trim(),
      description: notes.trim() || null,
      visual_style_id: styleId,
      duration_mode: seconds === null ? "auto" : "manual",
      target_duration: seconds,
    });
  };

  const chooseLength = (value: number | null) => {
    setSeconds(value);
    setIsOtherLength(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-video-title"
      onKeyDown={(event) => {
        // Escape must not throw away something already written
        if (event.key === "Escape" && !isSaving && !topic.trim() && !notes.trim()) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-3.5">
          <h3 id="create-video-title" className="text-lg font-bold text-slate-900">
            New short
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close"
            className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer disabled:opacity-50"
          >
            &times;
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5">
          <div>
            <label htmlFor="create-video-topic" className="mb-1.5 block text-sm font-semibold text-slate-900">
              What is your video about?
            </label>
            <input
              id="create-video-topic"
              type="text"
              autoFocus
              autoComplete="off"
              maxLength={300}
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              disabled={isSaving}
              placeholder="For example: Why do we get goosebumps?"
              className={FIELD_CLASS}
            />
          </div>

          <div>
            <label htmlFor="create-video-notes" className="mb-1.5 block text-sm font-semibold text-slate-900">
              Anything the AI should know? <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              id="create-video-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={isSaving}
              placeholder="For example: tell it as a mystery and end with a surprise"
              className={`${FIELD_CLASS} field-sizing-content max-h-48 min-h-16 resize-none`}
            />
          </div>

          <VisualStyleSelector
            value={styleId}
            onChange={setStyleId}
            label="How should it look?"
            disabled={isSaving}
          />

          <fieldset disabled={isSaving}>
            <legend className="mb-1.5 text-sm font-semibold text-slate-900">How long?</legend>
            <div className="flex flex-wrap items-center gap-1.5">
              <LengthButton isChosen={seconds === null && !isOtherLength} onClick={() => chooseLength(null)}>
                AI chooses
              </LengthButton>
              {DURATION_PRESETS.map((preset) => (
                <LengthButton
                  key={preset}
                  isChosen={seconds === preset && !isOtherLength}
                  onClick={() => chooseLength(preset)}
                >
                  {formatDurationChoice(preset)}
                </LengthButton>
              ))}
              <LengthButton
                isChosen={isOtherLength}
                onClick={() => {
                  setSeconds(seconds ?? 60);
                  setIsOtherLength(true);
                }}
              >
                Other
              </LengthButton>
            </div>
            {isOtherLength && (
              <label className="mt-2.5 flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="number"
                  autoFocus
                  min={MIN_VIDEO_DURATION_SECONDS}
                  max={MAX_VIDEO_DURATION_SECONDS}
                  value={Number.isNaN(seconds) ? "" : (seconds ?? "")}
                  onChange={(event) => setSeconds(event.target.valueAsNumber)}
                  className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-center text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                seconds ({MIN_VIDEO_DURATION_SECONDS} to {MAX_VIDEO_DURATION_SECONDS})
              </label>
            )}
          </fieldset>
        </div>

        <div className="border-t border-slate-100 px-6 py-3.5">
          {createMutation.isError && (
            <p role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {formatErrorMessage(createMutation.error)}
            </p>
          )}
          <div className="flex items-center justify-between gap-4">
            <p aria-live="polite" className="text-sm text-slate-500">
              {hint}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(hint) || isSaving}
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isSaving ? "Creating..." : "Create short"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

function LengthButton({
  isChosen,
  onClick,
  children,
}: {
  isChosen: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={isChosen}
      onClick={onClick}
      className={`rounded-lg border px-2 py-1.5 text-[13px] font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
        isChosen
          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}
