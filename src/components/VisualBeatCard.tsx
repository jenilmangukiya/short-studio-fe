"use client";

import { useMemo, useState } from "react";
import type {
  BeatMotionPlan,
  BeatTelemetryInfo,
  MotionIntensity,
  MotionMovement,
  VisualBeat,
} from "@/lib/types";
import {
  ALLOWED_VISUAL_INTENTS,
  ALLOWED_VISUAL_TECHNIQUES,
  CANONICAL_MOTION_INTENSITIES,
  CANONICAL_MOTION_MOVEMENTS,
  getBeatTransitionLabel,
  getMotionIntensityLabel,
  getMotionMovementLabel,
  getVisualIntentLabel,
  getVisualTechniqueLabel,
  MOTION_INTENSITY_LABELS,
  MOTION_MOVEMENT_LABELS,
  VISUAL_INTENT_LABELS,
  VISUAL_TECHNIQUE_LABELS,
  type VisualIntent,
  type VisualTechnique,
} from "@/lib/types";
import {
  type BeatImageSourceResult,
  getBeatImageStrategyDisplay,
  getBeatTimingDisplay,
  getTimelineTelemetryDisplay,
  resolveBeatImageSource,
  type ResolvedBeatTiming,
} from "@/lib/storyboard";
import { AuthenticatedImage } from "./AuthenticatedImage";

export interface VisualBeatCardProps {
  beat: VisualBeat;
  sceneIndex?: number;
  className?: string;
  videoId?: string;
  imageSource?: BeatImageSourceResult;
  onPreviewImage?: (sceneIndex: number, imageFile?: string | null) => void;
  /** Correlated render telemetry record for this beat */
  telemetry?: BeatTelemetryInfo | null;
  /** Authoritative timing resolution from continuous narration / render execution */
  resolvedTiming?: ResolvedBeatTiming | null;
  /** Beat editing callbacks */
  onEdit?: (beat: VisualBeat) => void;
  isEditing?: boolean;
  onSaveEdit?: (updatedBeat: Partial<VisualBeat>) => Promise<void> | void;
  onCancelEdit?: () => void;
  isSaving?: boolean;
}

/**
 * Presentation and editing card for an individual canonical VisualBeat.
 * Displays beat ordering, shot type, spoken narration fragment, visual description,
 * camera framing metadata, canonical beat motion plan, image sourcing strategy, beat thumbnail,
 * timing lifecycle (distinguishing estimated duration from aligned timing), entity bindings, and prompt.
 */
export function VisualBeatCard({
  beat,
  sceneIndex,
  className = "",
  videoId,
  imageSource,
  onPreviewImage,
  telemetry,
  resolvedTiming,
  onEdit,
  isEditing = false,
  onSaveEdit,
  onCancelEdit,
  isSaving = false,
}: VisualBeatCardProps) {
  // Local edit form state (initialized from beat)
  const [editDescription, setEditDescription] = useState(beat.visual_description || "");
  const [editPrompt, setEditPrompt] = useState(beat.image_prompt || beat.visual_description || "");
  const [editShotType, setEditShotType] = useState(beat.shot_type || "");
  const [editCameraAngle, setEditCameraAngle] = useState(beat.camera_angle || "");
  const [editFocalPoint, setEditFocalPoint] = useState(beat.focal_point || "");
  const [editVisualIntent, setEditVisualIntent] = useState<VisualIntent>(
    beat.visual_intent || "environmental_context"
  );
  const [editVisualTechnique, setEditVisualTechnique] = useState<VisualTechnique | "">(
    beat.visual_technique || ""
  );

  // Canonical beat motion editing state
  const [editMotionMovement, setEditMotionMovement] = useState<MotionMovement | "">(
    beat.motion?.movement || ""
  );
  const [editMotionIntensity, setEditMotionIntensity] = useState<MotionIntensity | "">(
    beat.motion?.intensity || ""
  );
  const [editFocalX, setEditFocalX] = useState<string>(
    beat.motion?.focal_x !== undefined && beat.motion?.focal_x !== null
      ? String(beat.motion.focal_x)
      : ""
  );
  const [editFocalY, setEditFocalY] = useState<string>(
    beat.motion?.focal_y !== undefined && beat.motion?.focal_y !== null
      ? String(beat.motion.focal_y)
      : ""
  );

  const [copyPromptStatus, setCopyPromptStatus] = useState<"idle" | "copied" | "failed">("idle");

  const handleCopyPrompt = async () => {
    const text = beat.image_prompt || beat.visual_description || "";
    if (!text) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setCopyPromptStatus("copied");
      setTimeout(() => setCopyPromptStatus("idle"), 2000);
    } catch {
      setCopyPromptStatus("failed");
      setTimeout(() => setCopyPromptStatus("idle"), 2000);
    }
  };

  const handleSave = async () => {
    if (!onSaveEdit) return;

    // Serialize canonical motion if specified
    let motionPayload: BeatMotionPlan | undefined = undefined;
    if (editMotionMovement && editMotionIntensity) {
      const parsedX = editFocalX.trim() !== "" ? parseFloat(editFocalX) : null;
      const parsedY = editFocalY.trim() !== "" ? parseFloat(editFocalY) : null;
      motionPayload = {
        movement: editMotionMovement as MotionMovement,
        intensity: editMotionIntensity as MotionIntensity,
        focal_x: parsedX !== null && Number.isFinite(parsedX) ? Math.max(0.0, Math.min(1.0, parsedX)) : null,
        focal_y: parsedY !== null && Number.isFinite(parsedY) ? Math.max(0.0, Math.min(1.0, parsedY)) : null,
      };
    }

    const updates: Partial<VisualBeat> = {};

    // Only include non-motion fields if they have genuinely changed to preserve motion-only classification
    const origDesc = (beat.visual_description || "").trim();
    if (editDescription.trim() !== origDesc) {
      updates.visual_description = editDescription.trim();
    }

    const origPrompt = (beat.image_prompt || "").trim();
    if (editPrompt.trim() !== origPrompt && editPrompt.trim() !== origDesc) {
      updates.image_prompt = editPrompt.trim();
    }

    const origShotType = (beat.shot_type || "").trim();
    if (editShotType.trim() !== origShotType) {
      updates.shot_type = editShotType.trim() || undefined;
    }

    const origCameraAngle = (beat.camera_angle || "").trim();
    if (editCameraAngle.trim() !== origCameraAngle) {
      updates.camera_angle = editCameraAngle.trim() || undefined;
    }

    const origFocalPoint = (beat.focal_point || "").trim();
    if (editFocalPoint.trim() !== origFocalPoint) {
      updates.focal_point = editFocalPoint.trim() || undefined;
    }

    if (editVisualIntent !== beat.visual_intent) {
      updates.visual_intent = editVisualIntent;
    }

    const origTech = beat.visual_technique || "";
    if (editVisualTechnique !== origTech) {
      updates.visual_technique = editVisualTechnique ? (editVisualTechnique as VisualTechnique) : undefined;
    }

    if (motionPayload !== undefined) {
      updates.motion = motionPayload;
    }

    await onSaveEdit(updates);
  };

  const handleFocalClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rawX = (e.clientX - rect.left) / rect.width;
    const rawY = (e.clientY - rect.top) / rect.height;
    const clampedX = Math.max(0.0, Math.min(1.0, rawX));
    const clampedY = Math.max(0.0, Math.min(1.0, rawY));
    setEditFocalX(clampedX.toFixed(2));
    setEditFocalY(clampedY.toFixed(2));
  };

  // Timing resolution: distinguish aligned from estimated
  const timing = useMemo(() => {
    if (resolvedTiming) {
      if (resolvedTiming.isExecuted) {
        return {
          text: `${resolvedTiming.formattedInterval}${
            resolvedTiming.frames ? ` (${resolvedTiming.frames}f)` : ""
          }`,
          status: "executed",
          isAligned: true,
          label: "Executed Render",
          badgeStyle: "bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold",
        };
      }
      if (resolvedTiming.timingType === "aligned") {
        return {
          text: resolvedTiming.formattedInterval,
          status: "aligned",
          isAligned: true,
          label: "Aligned Audio",
          badgeStyle: "bg-teal-50 text-teal-700 border-teal-200",
        };
      }
      if (resolvedTiming.timingType.includes("proportional")) {
        return {
          text: resolvedTiming.formattedInterval,
          status: "fallback",
          isAligned: false,
          label: "Estimated Pacing",
          badgeStyle: "bg-blue-50 text-blue-700 border-blue-200",
        };
      }
      if (resolvedTiming.isPending) {
        return {
          text: "Pending voiceover",
          status: "unassigned",
          isAligned: false,
          label: "Pending Timing",
          badgeStyle: "bg-slate-100 text-slate-600 border-slate-200",
        };
      }
      return {
        text: resolvedTiming.formattedInterval,
        status: "planned",
        isAligned: false,
        label: "Estimated Duration",
        badgeStyle: "bg-slate-100 text-slate-700 border-slate-200",
      };
    }

    const raw = getBeatTimingDisplay(beat);
    return {
      text: raw.text,
      status: raw.status,
      isAligned: raw.status === "aligned",
      label: raw.status === "aligned" ? "Aligned" : "Estimated",
      badgeStyle: raw.badgeStyle,
    };
  }, [resolvedTiming, beat]);

  const strategy = getBeatImageStrategyDisplay(beat.image_strategy);
  const resolvedImage =
    imageSource ??
    resolveBeatImageSource({
      beat,
      sceneIndex: sceneIndex ?? 1,
    });

  const telemetryDisplay = telemetry ? getTimelineTelemetryDisplay(telemetry) : null;

  const beatLabel =
    typeof sceneIndex === "number" && Number.isFinite(sceneIndex)
      ? `#${sceneIndex}.${beat.order}`
      : `Beat #${beat.order}`;

  const hasNarration = Boolean(beat.narration_text && beat.narration_text.trim());
  const hasDescription = Boolean(beat.visual_description && beat.visual_description.trim());
  const hasPrompt = Boolean(beat.image_prompt && beat.image_prompt.trim());
  const hasPurpose = Boolean(beat.visual_purpose && beat.visual_purpose.trim());

  const hasFramingMeta = Boolean(
    (beat.transition_from_previous && beat.transition_from_previous.trim()) ||
    (beat.camera_angle && beat.camera_angle.trim()) ||
    (beat.visual_technique && beat.visual_technique.trim()) ||
    (beat.focal_point && beat.focal_point.trim())
  );

  return (
    <div
      className={`rounded-xl border border-slate-200/90 bg-white p-3.5 space-y-2.5 transition shadow-2xs hover:border-slate-300 ${className}`}
    >
      {/* Top Header: Identifier, Shot Type, Strategy, Telemetry, and Timing Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex h-5 items-center justify-center rounded px-1.5 bg-indigo-50 text-indigo-700 font-bold text-xs border border-indigo-100">
            {beatLabel}
          </span>

          {beat.id && beat.id !== `beat_${beat.order}` && (
            <span className="text-[10px] font-mono text-slate-400">
              {beat.id}
            </span>
          )}

          {beat.shot_type && (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
              {beat.shot_type}
            </span>
          )}

          {/* Planned Camera Motion Badge */}
          {beat.motion ? (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
              title={`Planned Motion: ${getMotionMovementLabel(beat.motion.movement)}, Intensity: ${getMotionIntensityLabel(beat.motion.intensity)}${
                beat.motion.focal_x !== undefined && beat.motion.focal_x !== null && beat.motion.focal_y !== undefined && beat.motion.focal_y !== null
                  ? `, Focal Anchor: (${beat.motion.focal_x.toFixed(2)}, ${beat.motion.focal_y.toFixed(2)})`
                  : " (Auto Framing)"
              }`}
            >
              <span>🎬</span>
              <span>{getMotionMovementLabel(beat.motion.movement)}</span>
              <span className="text-indigo-300">•</span>
              <span className="font-normal capitalize">{beat.motion.intensity}</span>
              {beat.motion.focal_x !== undefined && beat.motion.focal_x !== null && beat.motion.focal_y !== undefined && beat.motion.focal_y !== null ? (
                <span className="font-mono text-[9px] text-indigo-500">
                  ({beat.motion.focal_x.toFixed(2)}, {beat.motion.focal_y.toFixed(2)})
                </span>
              ) : (
                <span className="text-[9px] text-indigo-400 font-normal italic">Auto</span>
              )}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300"
              title="Obsolete storyboard: missing canonical beat motion plan. Regeneration required."
            >
              <span>⚠️</span>
              <span>Missing Motion Plan</span>
            </span>
          )}

          {beat.visual_intent && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
              title={`Visual Intent: ${getVisualIntentLabel(beat.visual_intent)}`}
            >
              {getVisualIntentLabel(beat.visual_intent)}
            </span>
          )}

          {beat.visual_technique && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
              title={`Visual Technique: ${getVisualTechniqueLabel(beat.visual_technique)}`}
            >
              {getVisualTechniqueLabel(beat.visual_technique)}
            </span>
          )}

          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium border ${strategy.badgeStyle}`}
          >
            {strategy.label}
          </span>

          {/* Explicit Reuse Indicator */}
          {(resolvedImage.isReused || beat.source_image_id) && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200"
              title={`Reuses image: ${beat.source_image_id || resolvedImage.sourceImageId || "previous"}`}
            >
              <span>♻️</span> Reused ({beat.source_image_id || resolvedImage.sourceImageId})
            </span>
          )}

          {/* Telemetry Status Badge */}
          {telemetryDisplay && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border ${telemetryDisplay.badgeStyle}`}
              title={telemetryDisplay.accessibleText}
            >
              <span>{telemetryDisplay.icon}</span>
              <span>{telemetryDisplay.label}</span>
              {telemetry?.status === "rendered" && telemetry.frames ? (
                <span className="font-mono opacity-80 text-[9px]">{telemetry.frames}f</span>
              ) : null}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Timing Lifecycle Pill: Aligned vs Estimated */}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-medium border ${timing.badgeStyle}`}
            title={timing.label}
          >
            <span>{timing.isAligned ? "🎯" : "⏱️"}</span>
            <span>{timing.text}</span>
          </span>

          {/* Edit Beat Button */}
          {onEdit && !isEditing && (
            <button
              type="button"
              onClick={() => onEdit(beat)}
              className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 cursor-pointer shadow-2xs transition"
            >
              ✎ Edit
            </button>
          )}
        </div>
      </div>

      {/* Editing Form */}
      {isEditing ? (
        <div className="space-y-3 pt-1 bg-slate-50/60 p-3 rounded-lg border border-indigo-100">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Shot Type
              </label>
              <input
                type="text"
                value={editShotType}
                onChange={(e) => setEditShotType(e.target.value)}
                placeholder="e.g. close-up, medium, wide"
                className="w-full px-2.5 py-1 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Visual Intent
              </label>
              <select
                value={editVisualIntent}
                onChange={(e) => setEditVisualIntent(e.target.value as VisualIntent)}
                className="w-full px-2.5 py-1 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {ALLOWED_VISUAL_INTENTS.map((intent) => (
                  <option key={intent} value={intent}>
                    {VISUAL_INTENT_LABELS[intent]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Visual Technique
              </label>
              <select
                value={editVisualTechnique}
                onChange={(e) => setEditVisualTechnique(e.target.value as VisualTechnique)}
                className="w-full px-2.5 py-1 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">(None)</option>
                {ALLOWED_VISUAL_TECHNIQUES.map((tech) => (
                  <option key={tech} value={tech}>
                    {VISUAL_TECHNIQUE_LABELS[tech]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Camera Angle
              </label>
              <input
                type="text"
                value={editCameraAngle}
                onChange={(e) => setEditCameraAngle(e.target.value)}
                placeholder="e.g. eye_level, low_angle"
                className="w-full px-2.5 py-1 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Focal Point (Subject Description)
              </label>
              <input
                type="text"
                value={editFocalPoint}
                onChange={(e) => setEditFocalPoint(e.target.value)}
                placeholder="e.g. subject, facial reaction"
                className="w-full px-2.5 py-1 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Canonical Camera Motion Controls */}
          <div className="rounded-lg bg-white border border-indigo-200 p-3 space-y-2.5">
            <div className="flex items-center justify-between pb-1 border-b border-indigo-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                <span>🎬</span> Canonical Camera Motion
              </span>
              {editMotionMovement === "static" ? (
                <span className="text-[10px] text-amber-600 font-medium">
                  ℹ️ Intensity has no visual effect for static hold
                </span>
              ) : (
                <span className="text-[10px] text-slate-400">
                  Required: Movement & Intensity
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Movement Direction
                </label>
                <select
                  value={editMotionMovement}
                  onChange={(e) => setEditMotionMovement(e.target.value as MotionMovement)}
                  className="w-full px-2.5 py-1 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="" disabled>Select Camera Movement</option>
                  {CANONICAL_MOTION_MOVEMENTS.map((mv) => (
                    <option key={mv} value={mv}>
                      {MOTION_MOVEMENT_LABELS[mv]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Intensity
                </label>
                <select
                  value={editMotionIntensity}
                  onChange={(e) => setEditMotionIntensity(e.target.value as MotionIntensity)}
                  disabled={editMotionMovement === "static"}
                  className="w-full px-2.5 py-1 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 disabled:bg-slate-100"
                >
                  <option value="" disabled>Select Intensity</option>
                  {CANONICAL_MOTION_INTENSITIES.map((int) => (
                    <option key={int} value={int}>
                      {MOTION_INTENSITY_LABELS[int]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Focal Anchor Controls & Interactive Click-to-Frame */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Optional Focal Coordinates (Normalized 0.00 – 1.00)
                </label>
                <div className="flex items-center gap-1.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      setEditFocalX("");
                      setEditFocalY("");
                    }}
                    className="text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                  >
                    Auto Framing
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditFocalX("0.50");
                      setEditFocalY("0.42");
                    }}
                    className="text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                  >
                    Center Safe Zone (0.50, 0.42)
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-3">
                {/* Interactive Portrait Box if image is available */}
                {videoId && resolvedImage.isAvailable && (
                  <div
                    onClick={handleFocalClick}
                    className="relative w-12 sm:w-14 aspect-[9/16] rounded border border-indigo-300 bg-slate-900 cursor-crosshair overflow-hidden shrink-0 group select-none shadow-2xs"
                    title="Click anywhere to set focal anchor point"
                  >
                    <AuthenticatedImage
                      videoId={videoId}
                      beatId={resolvedImage.resolvedBeatId || beat.id}
                      sceneIndex={resolvedImage.resolvedSceneIndex ?? undefined}
                      alt="Focal framing target"
                      className="w-full h-full object-cover opacity-75 group-hover:opacity-90 transition pointer-events-none"
                    />
                    {editFocalX.trim() !== "" && editFocalY.trim() !== "" ? (
                      <div
                        className="absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-indigo-600 shadow-md pointer-events-none"
                        style={{
                          left: `${Math.max(0, Math.min(100, parseFloat(editFocalX) * 100))}%`,
                          top: `${Math.max(0, Math.min(100, parseFloat(editFocalY) * 100))}%`,
                        }}
                      />
                    ) : (
                      <div
                        className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white bg-indigo-500/60 pointer-events-none"
                        style={{ left: "50%", top: "42%" }}
                        title="Default framing (0.50, 0.42)"
                      />
                    )}
                  </div>
                )}

                <div className="flex-1 space-y-1">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 pl-2 flex items-center text-[10px] font-mono text-slate-400">
                          X:
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.00"
                          max="1.00"
                          value={editFocalX}
                          onChange={(e) => setEditFocalX(e.target.value)}
                          placeholder="Auto (0.50)"
                          className="w-full pl-6 pr-2 py-1 text-xs font-mono rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 pl-2 flex items-center text-[10px] font-mono text-slate-400">
                          Y:
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.00"
                          max="1.00"
                          value={editFocalY}
                          onChange={(e) => setEditFocalY(e.target.value)}
                          placeholder="Auto (0.42)"
                          className="w-full pl-6 pr-2 py-1 text-xs font-mono rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 italic">
                    {editFocalX.trim() === "" && editFocalY.trim() === ""
                      ? "Automatic framing: backend applies safe center defaults (0.50, 0.42) above subtitle zone."
                      : "Focal coordinates are planned framing anchors; actual camera viewport positions remain subject to backend crop safety."}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {beat.narration_text && (
            <div className="rounded bg-slate-50 border border-slate-200 p-2 text-xs">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Narration Fragment (Read-only)
                </span>
                <span className="text-[10px] text-slate-400 italic">Authoritative Script</span>
              </div>
              <p className="text-slate-700 font-serif leading-relaxed italic">
                &ldquo;{beat.narration_text}&rdquo;
              </p>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Visual Description
            </label>
            <textarea
              rows={2}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="w-full px-2.5 py-1 text-xs leading-relaxed rounded border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-700 mb-1">
              Image Prompt
            </label>
            <textarea
              rows={2}
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              className="w-full px-2.5 py-1 text-xs font-mono leading-relaxed rounded border border-slate-300 bg-slate-900 text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200">
            <button
              type="button"
              disabled={isSaving}
              onClick={onCancelEdit}
              className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer shadow-2xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="px-3 py-1 text-xs font-semibold rounded bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-2xs disabled:opacity-50"
            >
              {isSaving ? "Saving..." : "Save Beat"}
            </button>
          </div>
        </div>
      ) : (
        /* Body: Side-by-side Thumbnail and Beat Content */
        <div className="flex items-start gap-3 pt-0.5">
          {/* Compact 9:16 Beat Thumbnail & Image Strategy Column */}
          <div className="flex flex-col items-center shrink-0 w-14 sm:w-16">
            {resolvedImage.status === "new_image_required" ? (
              <div
                className="w-14 sm:w-16 aspect-[9/16] rounded-lg border border-dashed border-amber-300 bg-amber-50/60 flex flex-col items-center justify-center p-1 text-center shadow-2xs select-none"
                title="New image required for this beat"
              >
                <span className="text-base">✨</span>
                <span className="text-[8px] font-bold text-amber-800 leading-tight mt-1">
                  New image required
                </span>
              </div>
            ) : resolvedImage.status === "unavailable" ? (
              <div
                className="w-14 sm:w-16 aspect-[9/16] rounded-lg border border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-1 text-center select-none"
                title={resolvedImage.description || "Beat image unavailable"}
              >
                <span className="text-sm opacity-50">🖼️</span>
                <span className="text-[8px] font-medium text-slate-400 mt-1">
                  Unavailable
                </span>
              </div>
            ) : resolvedImage.isAvailable && videoId ? (
              <div className="relative group w-14 sm:w-16 aspect-[9/16]">
                <AuthenticatedImage
                  videoId={videoId}
                  beatId={resolvedImage.resolvedBeatId || beat.id}
                  sceneIndex={resolvedImage.resolvedSceneIndex ?? undefined}
                  alt={`${resolvedImage.sourceLabel} for ${beatLabel}`}
                  className="w-14 sm:w-16 aspect-[9/16] rounded-lg cursor-pointer ring-1 ring-slate-200 hover:ring-indigo-400 transition shadow-2xs overflow-hidden"
                  onClick={() => {
                    if (resolvedImage.resolvedSceneIndex !== null) {
                      onPreviewImage?.(resolvedImage.resolvedSceneIndex, resolvedImage.file);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (resolvedImage.resolvedSceneIndex !== null) {
                      onPreviewImage?.(resolvedImage.resolvedSceneIndex, resolvedImage.file);
                    }
                  }}
                  aria-label={`Preview ${resolvedImage.sourceLabel}`}
                  className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition rounded-lg cursor-pointer text-white text-[11px] font-semibold"
                >
                  🔍
                </button>
              </div>
            ) : (
              <div
                className="w-14 sm:w-16 aspect-[9/16] rounded-lg border border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-1 text-center select-none"
                title={resolvedImage.description || "Image not ready"}
              >
                <span className="text-sm opacity-50">🖼️</span>
                <span className="text-[8px] font-medium text-slate-500 mt-1 leading-tight">
                  Not ready
                </span>
                {resolvedImage.resolvedSceneIndex !== null && (
                  <span className="text-[7px] text-slate-400">
                    Sc {resolvedImage.resolvedSceneIndex}
                  </span>
                )}
              </div>
            )}

            {/* Source Subtitle Label under thumbnail */}
            <span
              className={`mt-1 text-[8px] sm:text-[9px] font-semibold tracking-wider uppercase text-center leading-tight line-clamp-2 ${
                resolvedImage.status === "scene_image"
                  ? "text-indigo-600"
                  : resolvedImage.status === "previous_image"
                  ? "text-purple-600"
                  : resolvedImage.status === "new_image_required"
                  ? "text-amber-700"
                  : "text-slate-400"
              }`}
            >
              {resolvedImage.sourceLabel}
            </span>
          </div>

          {/* Text Details Column */}
          <div className="flex-1 min-w-0 space-y-2">
            {/* Spoken Narration Text */}
            {hasNarration && (
              <div className="rounded-lg bg-slate-50/70 border border-slate-200/70 p-2 text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                  Narration Fragment
                </span>
                <p className="text-slate-800 font-serif leading-relaxed italic">
                  &ldquo;{beat.narration_text}&rdquo;
                </p>
              </div>
            )}

            {/* Visual Moment Description */}
            {hasDescription && (
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                  Visual Description
                </span>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {beat.visual_description}
                </p>
              </div>
            )}

            {/* Image Prompt Box */}
            {hasPrompt && (
              <div className="rounded-lg bg-slate-900 text-slate-100 p-2 text-xs font-mono border border-slate-800 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300">
                    Prompt
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                  >
                    {copyPromptStatus === "copied"
                      ? "✓ Copied"
                      : copyPromptStatus === "failed"
                      ? "✕ Failed"
                      : "Copy"}
                  </button>
                </div>
                <p className="leading-relaxed text-slate-200 text-[11px] whitespace-pre-wrap select-all">
                  {beat.image_prompt}
                </p>
              </div>
            )}

            {/* Visual Purpose */}
            {hasPurpose && (
              <div className="text-[11px] text-slate-600 flex items-baseline gap-1.5">
                <span className="font-semibold text-slate-400 text-[10px] uppercase tracking-wider shrink-0">
                  Purpose:
                </span>
                <span className="text-slate-700">{beat.visual_purpose}</span>
              </div>
            )}

            {/* Entity Bindings */}
            {beat.entity_bindings && typeof beat.entity_bindings === "object" && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] bg-slate-50 p-1.5 rounded border border-slate-200">
                <span className="font-bold text-slate-500 uppercase tracking-wider">Bindings:</span>
                {Object.entries(beat.entity_bindings).map(([key, val]) => (
                  <span
                    key={key}
                    className="inline-flex items-center px-1.5 py-0.5 rounded bg-white text-slate-700 border border-slate-200 font-mono text-[9px]"
                  >
                    <span className="text-slate-400 mr-1">{key}:</span>
                    {typeof val === "object" && val !== null ? JSON.stringify(val) : String(val)}
                  </span>
                ))}
              </div>
            )}

            {/* Render Execution Metadata (when rendered) */}
            {telemetry?.status === "rendered" && (
              <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-2.5 text-xs space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                    <span>🎬</span> Executed Motion Telemetry
                  </span>
                  {telemetry.frames ? (
                    <span className="font-mono text-[10px] text-emerald-700 font-semibold">
                      {telemetry.durationSeconds ? `${telemetry.durationSeconds.toFixed(2)}s` : ""} ({telemetry.frames} frames)
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[10px]">
                  <div className="bg-white/80 p-1.5 rounded border border-emerald-100">
                    <span className="text-slate-400 block font-medium">Executed Movement:</span>
                    <span className="font-semibold text-emerald-900 font-mono">
                      {telemetry.animation?.animation_type || "—"}
                    </span>
                    {telemetry.animation?.intensity && (
                      <span className="text-slate-500 font-normal"> ({telemetry.animation.intensity})</span>
                    )}
                  </div>
                  <div className="bg-white/80 p-1.5 rounded border border-emerald-100">
                    <span className="text-slate-400 block font-medium">Resolved Zoom:</span>
                    <span className="font-semibold text-emerald-900 font-mono">
                      {telemetry.animation?.start_scale !== undefined && telemetry.animation?.end_scale !== undefined
                        ? `${telemetry.animation.start_scale.toFixed(2)}x → ${telemetry.animation.end_scale.toFixed(2)}x`
                        : "1.00x"}
                    </span>
                  </div>
                  <div className="bg-white/80 p-1.5 rounded border border-emerald-100">
                    <span className="text-slate-400 block font-medium">Viewport Center:</span>
                    <span className="font-semibold text-emerald-900 font-mono">
                      {telemetry.animation?.start_coords && telemetry.animation?.end_coords
                        ? `(${telemetry.animation.start_coords[0]?.toFixed(2)}, ${telemetry.animation.start_coords[1]?.toFixed(2)}) → (${telemetry.animation.end_coords[0]?.toFixed(2)}, ${telemetry.animation.end_coords[1]?.toFixed(2)})`
                        : telemetry.animation?.focal_coords
                        ? `Anchor: (${telemetry.animation.focal_coords[0]?.toFixed(2)}, ${telemetry.animation.focal_coords[1]?.toFixed(2)})`
                        : "Center"}
                    </span>
                  </div>
                </div>
                {/* Comparison with Planned Motion */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-emerald-100/80 text-[10px] text-emerald-900">
                  <span className="text-slate-500 font-medium">Planned:</span>
                  {beat.motion ? (
                    <span className="font-mono">
                      {getMotionMovementLabel(beat.motion.movement)} • {getMotionIntensityLabel(beat.motion.intensity)}
                      {beat.motion.focal_x !== undefined && beat.motion.focal_x !== null && beat.motion.focal_y !== undefined && beat.motion.focal_y !== null
                        ? ` [anchor: ${beat.motion.focal_x.toFixed(2)}, ${beat.motion.focal_y.toFixed(2)}]`
                        : " [auto framing]"}
                    </span>
                  ) : (
                    <span className="text-amber-700 italic">No planned motion recorded</span>
                  )}
                  {telemetry.feasibilityStatus && (
                    <span className="ml-auto inline-flex items-center px-1.5 py-0.5 rounded bg-white text-slate-600 border border-emerald-100 text-[9px]">
                      Feasibility: {telemetry.feasibilityStatus}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Scene Fallback Alert Banner (when beat was skipped due to scene fallback) */}
            {telemetry?.status === "scene_fallback" && (
              <div className="rounded-lg bg-amber-50/80 border border-amber-200 p-2 text-xs text-amber-900 flex items-start gap-1.5 shadow-2xs">
                <span className="text-xs shrink-0 mt-0.5">⚠️</span>
                <div>
                  <span className="font-bold">Scene-Level Fallback: </span>
                  <span>
                    Individual beat animation skipped ({telemetry.beatFallbackReason || telemetry.fallbackReason || "Reverted to scene-level animation"}).
                  </span>
                </div>
              </div>
            )}

            {/* Stale Render Alert Banner */}
            {telemetry?.status === "stale" && (
              <div className="rounded-lg bg-purple-50/80 border border-purple-200 p-2 text-xs text-purple-900 flex items-start gap-1.5 shadow-2xs">
                <span className="text-xs shrink-0 mt-0.5">🔄</span>
                <div>
                  <span className="font-bold">Stale Render: </span>
                  <span>Render telemetry is outdated because an upstream step was revised.</span>
                </div>
              </div>
            )}

            {/* Transition, Camera Angle, Technique, and Focal Point */}
            {hasFramingMeta && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                {beat.transition_from_previous && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200">
                    <span className="text-slate-400">Transition:</span> {getBeatTransitionLabel(beat.transition_from_previous)}
                  </span>
                )}
                {beat.camera_angle && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200">
                    <span className="text-slate-400">Angle:</span> {beat.camera_angle}
                  </span>
                )}
                {beat.visual_technique && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200">
                    <span className="text-slate-400">Technique:</span> {getVisualTechniqueLabel(beat.visual_technique)}
                  </span>
                )}
                {beat.focal_point && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200">
                    <span className="text-slate-400">Focal:</span> {beat.focal_point}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
