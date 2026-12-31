"use client";

import { useEffect, useState } from "react";
import type { ImageItem, SubtitleStyleId, SubtitleStyleOut } from "@/lib/types";
import { getSubtitleStyleLabel, getSubtitleWordStyle } from "@/lib/subtitles";
import { useAuthenticatedImage } from "./AuthenticatedImage";

interface SubtitleStylePickerProps {
  videoId: string;
  styles: SubtitleStyleOut[];
  selectedId: SubtitleStyleId;
  appliedId: SubtitleStyleId;
  /** First words of the video, shown in every style. */
  sampleWords: string[];
  /** Scene image behind the sample words. */
  previewImage?: ImageItem;
  disabled?: boolean;
  onSelect: (styleId: SubtitleStyleId) => void;
}

const WORD_MS = 550;

/** Picture tiles that show the user's own scene and words in each subtitle style. */
export function SubtitleStylePicker({
  videoId,
  styles,
  selectedId,
  appliedId,
  sampleWords,
  previewImage,
  disabled = false,
  onSelect,
}: SubtitleStylePickerProps) {
  const words = sampleWords.length > 0 ? sampleWords : ["Your", "words", "here"];
  const wordCount = words.length;
  const [tick, setTick] = useState(0);

  // Move the highlight from word to word, like in the real video
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setTick((value) => value + 1), WORD_MS);
    return () => clearInterval(timer);
  }, []);
  const activeWord = tick % wordCount;

  const { imageUrl } = useAuthenticatedImage({
    videoId,
    beatId: previewImage?.beat_id || previewImage?.id,
    sceneIndex: previewImage?.index,
    promptHash: `${previewImage?.prompt_hash}:${previewImage?.image_revision_id || "legacy"}`,
    enabled: Boolean(previewImage),
  });

  return (
    <div className="grid grid-cols-2 gap-3" data-testid="styles-grid">
      {styles.map((style) => {
        const styleId = style.id as SubtitleStyleId;
        const isSelected = styleId === selectedId;
        const isApplied = styleId === appliedId;
        const isBig = styleId === "big_story";

        return (
          <button
            key={style.id}
            type="button"
            data-testid={`style-option-${style.id}`}
            data-selected={isSelected}
            data-applied={isApplied}
            aria-pressed={isSelected}
            title={style.description}
            onClick={() => onSelect(styleId)}
            disabled={disabled}
            className="group text-center cursor-pointer focus:outline-hidden disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span
              className={`relative flex aspect-[3/4] items-end justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-sky-400 via-indigo-500 to-slate-900 bg-cover bg-center transition duration-150 group-focus-visible:ring-4 group-focus-visible:ring-indigo-300 ${
                isSelected
                  ? "ring-4 ring-indigo-600"
                  : "ring-1 ring-slate-300 group-hover:ring-2 group-hover:ring-indigo-400"
              }`}
              style={imageUrl ? { backgroundImage: `url("${imageUrl}")` } : undefined}
            >
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow"
                >
                  ✓
                </span>
              )}
              <span
                className={`mx-2 mb-[14%] flex flex-wrap items-center justify-center leading-tight ${
                  isBig ? "gap-x-2 text-2xl" : "gap-x-1.5 rounded-xl bg-black/65 px-2.5 py-1.5 text-base"
                }`}
              >
                {words.map((word, idx) => {
                  const look = getSubtitleWordStyle(styleId, idx === activeWord);
                  return (
                    <span
                      key={idx}
                      style={{
                        color: look.color,
                        fontFamily: look.fontFamily,
                        fontWeight: look.fontWeight,
                        textTransform: look.textTransform,
                        textShadow: look.textShadow,
                        WebkitTextStroke: isBig ? look.textStroke : look.textStroke && "1px #000000",
                        paintOrder: look.paintOrder,
                        transition: "color 120ms linear",
                      }}
                    >
                      {word}
                    </span>
                  );
                })}
              </span>
            </span>
            <span
              className={`mt-2 block text-sm font-semibold ${isSelected ? "text-indigo-700" : "text-slate-800"}`}
            >
              {getSubtitleStyleLabel(style.id, style.name)}
            </span>
            <span className="block h-4 text-xs text-emerald-700">{isApplied ? "In your video now" : ""}</span>
          </button>
        );
      })}
    </div>
  );
}
