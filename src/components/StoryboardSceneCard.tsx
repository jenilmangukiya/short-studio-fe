"use client";

import type { ReactNode } from "react";
import type { VisualBeat } from "@/lib/types";
import type { BeatImageSourceResult, ValidatedScene } from "@/lib/storyboard";
import { firstSentence } from "@/lib/video-bible-ui";
import { AuthenticatedImage } from "./AuthenticatedImage";

interface StoryboardSceneCardProps {
  scene: ValidatedScene;
  videoId?: string;
  imageSources: Map<string, BeatImageSourceResult>;
  onPreviewImage: (beat: VisualBeat, sceneIndex: number, file?: string | null) => void;
  isOpen: boolean;
  onToggle: () => void;
  /** Full shot details and editing tools, shown only when open. */
  children: ReactNode;
}

/** Quick view of one scene: what is said, what is shown and how long it lasts. */
export function StoryboardSceneCard({
  scene,
  videoId,
  imageSources,
  onPreviewImage,
  isOpen,
  onToggle,
  children,
}: StoryboardSceneCardProps) {
  const beats = scene.visual_beats ?? [];

  return (
    <article
      id={`scene-card-${scene.index}`}
      className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-slate-900">
          Scene {scene.index}
          <span className="ml-2 text-xs font-medium text-slate-500">{Math.round(scene.est_seconds)}s</span>
        </h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-controls={`scene-${scene.index}-beats-panel`}
          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 cursor-pointer"
        >
          {isOpen ? "Close details" : "Details and editing"}
        </button>
      </div>

      <div className="mt-2 grid gap-4 md:grid-cols-5">
        <p className="md:col-span-2 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">{scene.narration}</p>

        {beats.length === 0 ? (
          <p className="md:col-span-3 self-start rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            This scene has no shots yet. Rerun the Storyboard step to create them.
          </p>
        ) : (
          <ul className="md:col-span-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {beats.map((beat) => {
              const source = imageSources.get(beat.id || `${scene.index}_${beat.order}`);
              const imageScene = source?.resolvedSceneIndex ?? null;
              return (
                <li key={beat.id || beat.order} className="flex gap-3 rounded-lg bg-slate-50 p-2">
                  {source?.isAvailable && videoId ? (
                    <AuthenticatedImage
                      videoId={videoId}
                      beatId={source.resolvedBeatId || beat.id}
                      sceneIndex={imageScene ?? undefined}
                      alt={`Scene ${scene.index}, shot ${beat.order}`}
                      className="w-16 shrink-0 aspect-[9/16] overflow-hidden rounded-md cursor-pointer"
                      onClick={() => {
                        if (imageScene !== null) onPreviewImage(beat, imageScene, source.file);
                      }}
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      title="Picture not made yet"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white text-lg"
                    >
                      🖼️
                    </span>
                  )}
                  <p className="self-start text-xs leading-relaxed text-slate-600 line-clamp-4">
                    {firstSentence(beat.visual_description || beat.image_prompt)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {isOpen && (
        <div id={`scene-${scene.index}-beats-panel`} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          {children}
        </div>
      )}
    </article>
  );
}
