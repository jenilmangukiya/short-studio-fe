"use client";

import { useId } from "react";
import Image from "next/image";
import { useVisualStyles } from "@/lib/useVisualStyles";
import type { VisualStyleId } from "@/lib/types";
import { STYLE_VISUAL_METADATA } from "@/lib/visual-style-ui";

export function StyleMotifIcon({
  iconName,
  className = "w-7 h-7",
}: {
  iconName: "cube" | "stickman" | "drama";
  className?: string;
}) {
  if (iconName === "stickman") {
    return (
      <svg
        className={`${className} text-white/90 drop-shadow-md`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* White circle head */}
        <circle cx="12" cy="5" r="3" fill="#FFFFFF" stroke="#000000" strokeWidth="1.5" />
        {/* Slender stick body */}
        <line x1="12" y1="8" x2="12" y2="15" stroke="#FFFFFF" strokeWidth="2.5" />
        {/* Slender arms */}
        <line x1="8" y1="11" x2="16" y2="11" stroke="#FFFFFF" strokeWidth="2" />
        {/* Slender legs */}
        <line x1="12" y1="15" x2="8" y2="21" stroke="#FFFFFF" strokeWidth="2" />
        <line x1="12" y1="15" x2="16" y2="21" stroke="#FFFFFF" strokeWidth="2" />
      </svg>
    );
  }

  if (iconName === "drama") {
    return (
      <svg
        className={`${className} text-pink-300 drop-shadow-[0_0_8px_rgba(233,30,99,0.7)]`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Chibi head with hair silhouette */}
        <path
          d="M12 3c-4.5 0-7 3-7 6.5 0 3 2.5 5.5 5.5 5.5h3c3 0 5.5-2.5 5.5-5.5C19 6 16.5 3 12 3z"
          fill="#FFFFFF"
          stroke="#212529"
          strokeWidth="1.25"
        />
        {/* Stylized eyes */}
        <ellipse cx="9.5" cy="9.5" rx="1.2" ry="1.8" fill="#212529" />
        <ellipse cx="14.5" cy="9.5" rx="1.2" ry="1.8" fill="#212529" />
        {/* Dramatic rim contour */}
        <path d="M7 16l-2 5h14l-2-5" stroke="#E91E63" strokeWidth="1.75" fill="rgba(233,30,99,0.3)" />
      </svg>
    );
  }

  // legacy_default: 3D isometric cube
  return (
    <svg
      className={`${className} text-sky-600 drop-shadow-sm`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M12 2l9 4.5v11L12 22 3 17.5v-11L12 2z"
        fill="url(#cube-gradient)"
        stroke="#60A5FA"
        strokeWidth="1.5"
      />
      <path d="M12 2v20" stroke="#93C5FD" strokeWidth="1.5" />
      <path d="M21 6.5l-9 5.5-9-5.5" stroke="#93C5FD" strokeWidth="1.5" />
      <defs>
        <linearGradient id="cube-gradient" x1="3" y1="2" x2="21" y2="22">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="50%" stopColor="#BAE6FD" />
          <stop offset="100%" stopColor="#FED7AA" />
        </linearGradient>
      </defs>
    </svg>
  );
}

interface VisualStyleSelectorProps {
  value: VisualStyleId | null;
  onChange: (styleId: VisualStyleId) => void;
  label: string;
  disabled?: boolean;
}

export function VisualStyleSelector({ value, onChange, label, disabled = false }: VisualStyleSelectorProps) {
  const { data, isLoading, isError, refetch } = useVisualStyles();
  const groupName = useId();
  const styles = data?.styles ?? [];

  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-sm font-semibold text-slate-900">{label}</legend>

      {isLoading ? (
        <div className="grid grid-cols-3 gap-3" aria-label="Loading styles">
          {[1, 2, 3].map((index) => (
            <div key={index} className="h-44 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : isError || styles.length === 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <span>The styles could not be loaded.</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold transition hover:bg-amber-100 cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {styles.map((style) => {
            const isSelected = value === style.id;
            const look = STYLE_VISUAL_METADATA[style.id];
            return (
              <label
                key={style.id}
                title={style.description}
                className={`relative overflow-hidden rounded-xl border bg-white has-focus-visible:ring-2 has-focus-visible:ring-indigo-500/50 ${
                  disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                } ${
                  isSelected
                    ? "border-indigo-600 ring-2 ring-indigo-600"
                    : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <input
                  type="radio"
                  name={groupName}
                  value={style.id}
                  checked={isSelected}
                  onChange={() => onChange(style.id)}
                  className="sr-only"
                />
                {look ? (
                  <Image
                    src={look.sampleImage}
                    alt=""
                    width={400}
                    height={400}
                    sizes="200px"
                    loading="eager"
                    className="aspect-[4/3] w-full object-cover object-top"
                  />
                ) : (
                  <div className="aspect-[4/3] w-full bg-slate-100" />
                )}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-md"
                  >
                    ✓
                  </span>
                )}
                <span className="block px-2.5 py-2">
                  <span className="block text-[13px] font-semibold text-slate-900">
                    {look?.shortName ?? style.name}
                  </span>
                  <span className="block text-xs text-slate-500">{look?.shortDescription ?? style.category}</span>
                </span>
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
