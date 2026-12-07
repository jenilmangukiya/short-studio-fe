"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  AudioAssetType,
  AudioEnergy,
  AudioIntention,
  AudioProminence,
  AudioTimingAnchor,
  DurationMode,
  PlaybackBehavior,
  StoryboardScene,
  TimingAnchorKind,
} from "@/lib/types";
import {
  AUDIO_ASSET_TYPES,
  AUDIO_CATEGORY_LABELS,
  AUDIO_ENERGIES,
  AUDIO_ENERGY_LABELS,
  AUDIO_PROMINENCES,
  DURATION_MODES,
  DURATION_MODE_LABELS,
  PLAYBACK_BEHAVIORS,
  PLAYBACK_BEHAVIOR_LABELS,
  TIMING_ANCHOR_KINDS,
  TIMING_ANCHOR_LABELS,
  countNarrationPhraseOccurrences,
  getProminenceLabel,
  validateAudioIntention,
} from "@/lib/audio";

interface AudioIntentionEditorModalProps {
  isOpen: boolean;
  mode: "create" | "edit";
  initialIntention: AudioIntention;
  scenes: StoryboardScene[];
  scriptNarration?: string;
  existingIntentions: AudioIntention[];
  onClose: () => void;
  onSave: (intention: AudioIntention) => void;
}

function splitCommaList(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function truncateText(text: string, maxLen: number = 55): string {
  const clean = (text || "").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

interface BeatOption {
  beatId: string;
  sceneIndex: number;
  order: number;
  narrationText: string;
  label: string;
}

function buildBeatOptions(scenes: StoryboardScene[]): BeatOption[] {
  const opts: BeatOption[] = [];
  for (const sc of scenes) {
    for (const beat of sc.visual_beats || []) {
      if (!beat.id) continue;
      opts.push({
        beatId: beat.id,
        sceneIndex: sc.index,
        order: beat.order,
        narrationText: beat.narration_text || "",
        label: `Scene ${sc.index} • Beat #${beat.order}: "${truncateText(
          beat.narration_text || beat.visual_description || beat.id,
          45
        )}"`,
      });
    }
  }
  return opts;
}

function AnchorSelector({
  anchor,
  scenes,
  beatOptions,
  scriptNarration,
  allowBroadSpans = true,
  onChange,
}: {
  anchor: AudioTimingAnchor;
  scenes: StoryboardScene[];
  beatOptions: BeatOption[];
  scriptNarration: string;
  allowBroadSpans?: boolean;
  onChange: (next: AudioTimingAnchor) => void;
}) {
  const allowedKinds = allowBroadSpans
    ? TIMING_ANCHOR_KINDS
    : TIMING_ANCHOR_KINDS.filter((k) => k !== "entire_video" && k !== "narrative_section");

  const firstSceneIndex = scenes[0]?.index ?? 1;
  const firstBeat = beatOptions[0];

  const handleKindChange = (kind: TimingAnchorKind) => {
    if (kind === "entire_video") {
      onChange({ kind, offset_seconds: Math.max(0, anchor.offset_seconds ?? 0) });
    } else if (kind === "scene_start" || kind === "scene_duration") {
      onChange({
        kind,
        scene_index: anchor.scene_index ?? firstSceneIndex,
        offset_seconds: anchor.offset_seconds ?? 0,
      });
    } else if (kind === "narrative_section") {
      const startIdx = anchor.scene_index ?? firstSceneIndex;
      const lastIdx = scenes[scenes.length - 1]?.index ?? startIdx;
      onChange({
        kind,
        scene_index: startIdx,
        end_scene_index:
          anchor.end_scene_index && anchor.end_scene_index >= startIdx
            ? anchor.end_scene_index
            : lastIdx,
        offset_seconds: anchor.offset_seconds ?? 0,
      });
    } else if (kind === "beat_start" || kind === "beat_duration") {
      const matched =
        beatOptions.find((b) => b.beatId === anchor.beat_id) || firstBeat;
      onChange({
        kind,
        scene_index: matched?.sceneIndex ?? firstSceneIndex,
        beat_id: matched?.beatId ?? "",
        offset_seconds: anchor.offset_seconds ?? 0,
      });
    } else {
      onChange({
        kind: "narration_phrase",
        scene_index: anchor.scene_index ?? null,
        beat_id: anchor.beat_id ?? null,
        narration_phrase: anchor.narration_phrase ?? "",
        phrase_occurrence: anchor.phrase_occurrence ?? 1,
        offset_seconds: anchor.offset_seconds ?? 0,
      });
    }
  };

  // Compute live phrase match count in current scope
  const phraseMatchInfo = useMemo(() => {
    if (anchor.kind !== "narration_phrase") return null;
    const phrase = (anchor.narration_phrase || "").trim();
    let scopeText = scriptNarration.trim()
      ? scriptNarration
      : scenes.map((s) => s.narration).join(" ");
    let scopeLabel = "full script narration";

    if (anchor.beat_id) {
      const b = beatOptions.find((opt) => opt.beatId === anchor.beat_id);
      if (b) {
        scopeText = b.narrationText;
        scopeLabel = `Scene ${b.sceneIndex} Beat #${b.order}`;
      }
    } else if (anchor.scene_index != null) {
      const sc = scenes.find((s) => s.index === anchor.scene_index);
      if (sc) {
        scopeText = sc.narration;
        scopeLabel = `Scene ${sc.index}`;
      }
    }

    const count = phrase ? countNarrationPhraseOccurrences(scopeText, phrase) : 0;
    return { count, scopeLabel, scopeText };
  }, [anchor, beatOptions, scenes, scriptNarration]);

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
            Anchor Type
          </label>
          <select
            value={anchor.kind}
            onChange={(e) => handleKindChange(e.target.value as TimingAnchorKind)}
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
            data-testid="anchor-kind-select"
          >
            {allowedKinds.map((k) => (
              <option key={k} value={k}>
                {TIMING_ANCHOR_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
            Relative Offset (seconds)
          </label>
          <input
            type="number"
            step="0.1"
            min={anchor.kind === "entire_video" ? 0 : -10}
            max={30}
            value={anchor.offset_seconds ?? 0}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              onChange({
                ...anchor,
                offset_seconds: Number.isFinite(val) ? val : 0,
              });
            }}
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white font-mono"
          />
        </div>
      </div>

      {(anchor.kind === "scene_start" || anchor.kind === "scene_duration") && (
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
            Target Scene
          </label>
          <select
            value={anchor.scene_index ?? firstSceneIndex}
            onChange={(e) =>
              onChange({
                ...anchor,
                scene_index: Number(e.target.value),
              })
            }
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
          >
            {scenes.map((sc) => (
              <option key={sc.index} value={sc.index}>
                Scene {sc.index}: &ldquo;{truncateText(sc.narration, 60)}&rdquo;
              </option>
            ))}
          </select>
        </div>
      )}

      {anchor.kind === "narrative_section" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Start Scene
            </label>
            <select
              value={anchor.scene_index ?? firstSceneIndex}
              onChange={(e) => {
                const nextStart = Number(e.target.value);
                onChange({
                  ...anchor,
                  scene_index: nextStart,
                  end_scene_index:
                    anchor.end_scene_index != null && anchor.end_scene_index >= nextStart
                      ? anchor.end_scene_index
                      : nextStart,
                });
              }}
              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
            >
              {scenes.map((sc) => (
                <option key={sc.index} value={sc.index}>
                  Scene {sc.index}: &ldquo;{truncateText(sc.narration, 45)}&rdquo;
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              End Scene
            </label>
            <select
              value={anchor.end_scene_index ?? firstSceneIndex}
              onChange={(e) =>
                onChange({
                  ...anchor,
                  end_scene_index: Number(e.target.value),
                })
              }
              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
            >
              {scenes
                .filter((sc) => sc.index >= (anchor.scene_index ?? 1))
                .map((sc) => (
                  <option key={sc.index} value={sc.index}>
                    Scene {sc.index}: &ldquo;{truncateText(sc.narration, 45)}&rdquo;
                  </option>
                ))}
            </select>
          </div>
        </div>
      )}

      {(anchor.kind === "beat_start" || anchor.kind === "beat_duration") && (
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
            Target Visual Beat
          </label>
          <select
            value={anchor.beat_id ?? ""}
            onChange={(e) => {
              const selected = beatOptions.find((b) => b.beatId === e.target.value);
              onChange({
                ...anchor,
                beat_id: e.target.value,
                scene_index: selected?.sceneIndex ?? anchor.scene_index ?? firstSceneIndex,
              });
            }}
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
            data-testid="anchor-beat-select"
          >
            {beatOptions.length === 0 ? (
              <option value="">No visual beats available</option>
            ) : (
              beatOptions.map((b) => (
                <option key={b.beatId} value={b.beatId}>
                  {b.label}
                </option>
              ))
            )}
          </select>
        </div>
      )}

      {anchor.kind === "narration_phrase" && (
        <div className="space-y-2 rounded-lg bg-slate-50 border border-slate-200 p-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Scope (Optional Scene Filter)
              </label>
              <select
                value={anchor.scene_index ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange({
                    ...anchor,
                    scene_index: val ? Number(val) : null,
                    beat_id: null,
                  });
                }}
                className="w-full px-2 py-1 rounded border border-slate-300 text-xs text-slate-900 bg-white"
              >
                <option value="">Entire Narration Script</option>
                {scenes.map((sc) => (
                  <option key={sc.index} value={sc.index}>
                    Scene {sc.index} Only
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Scope (Optional Beat Filter)
              </label>
              <select
                value={anchor.beat_id ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  const b = beatOptions.find((opt) => opt.beatId === val);
                  onChange({
                    ...anchor,
                    beat_id: val || null,
                    scene_index: b ? b.sceneIndex : anchor.scene_index ?? null,
                  });
                }}
                className="w-full px-2 py-1 rounded border border-slate-300 text-xs text-slate-900 bg-white"
              >
                <option value="">All Beats in Scope</option>
                {beatOptions
                  .filter(
                    (b) => anchor.scene_index == null || b.sceneIndex === anchor.scene_index
                  )
                  .map((b) => (
                    <option key={b.beatId} value={b.beatId}>
                      Scene {b.sceneIndex} • Beat #{b.order}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Spoken Narration Phrase (Read-Only Context Match)
            </label>
            <input
              type="text"
              value={anchor.narration_phrase ?? ""}
              onChange={(e) =>
                onChange({
                  ...anchor,
                  narration_phrase: e.target.value,
                  phrase_occurrence: 1,
                })
              }
              placeholder="Enter exact spoken phrase from the narration..."
              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
              data-testid="narration-phrase-input"
            />
            {phraseMatchInfo && (anchor.narration_phrase || "").trim() && (
              <div className="mt-1 text-[11px]">
                {phraseMatchInfo.count === 0 ? (
                  <span className="text-rose-700 font-medium">
                    ✗ Phrase not found in {phraseMatchInfo.scopeLabel}.
                  </span>
                ) : (
                  <span className="text-emerald-700 font-medium">
                    ✓ Found {phraseMatchInfo.count}{" "}
                    {phraseMatchInfo.count === 1 ? "occurrence" : "occurrences"} in{" "}
                    {phraseMatchInfo.scopeLabel}.
                  </span>
                )}
              </div>
            )}
          </div>

          {phraseMatchInfo && phraseMatchInfo.count > 1 && (
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Phrase Occurrence
              </label>
              <select
                value={anchor.phrase_occurrence ?? 1}
                onChange={(e) =>
                  onChange({
                    ...anchor,
                    phrase_occurrence: Number(e.target.value),
                  })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                data-testid="phrase-occurrence-select"
              >
                {Array.from({ length: phraseMatchInfo.count }, (_, idx) => idx + 1).map(
                  (occNum) => (
                    <option key={occNum} value={occNum}>
                      Occurrence #{occNum} of {phraseMatchInfo.count}
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          {phraseMatchInfo && (
            <div className="text-[10px] text-slate-500 bg-white rounded p-2 border border-slate-200 max-h-20 overflow-y-auto">
              <span className="font-semibold text-slate-600 block mb-0.5">
                Narration Context ({phraseMatchInfo.scopeLabel}, read-only):
              </span>
              <span className="italic">&ldquo;{phraseMatchInfo.scopeText}&rdquo;</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AudioIntentionEditorModal({
  isOpen,
  mode,
  initialIntention,
  scenes,
  scriptNarration = "",
  existingIntentions,
  onClose,
  onSave,
}: AudioIntentionEditorModalProps) {
  const [draft, setDraft] = useState<AudioIntention>(() => initialIntention);
  const [tagsText, setTagsText] = useState(() =>
    (initialIntention.identity_tags || []).join(", ")
  );
  const [moodsText, setMoodsText] = useState(() =>
    (initialIntention.moods || []).join(", ")
  );
  const [environmentsText, setEnvironmentsText] = useState(() =>
    (initialIntention.environments || []).join(", ")
  );
  const [eventsText, setEventsText] = useState(() =>
    (initialIntention.events || []).join(", ")
  );
  const [constraintsText, setConstraintsText] = useState(() =>
    (initialIntention.context_constraints || []).join(", ")
  );
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const beatOptions = useMemo(() => buildBeatOptions(scenes), [scenes]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const builtCandidate: AudioIntention = {
    ...draft,
    description: draft.description.trim(),
    narrative_purpose: draft.narrative_purpose.trim(),
    identity_tags: splitCommaList(tagsText),
    moods: splitCommaList(moodsText),
    environments: splitCommaList(environmentsText),
    events: splitCommaList(eventsText),
    context_constraints: splitCommaList(constraintsText),
  };

  const validationErrors = validateAudioIntention(
    builtCandidate,
    scenes,
    scriptNarration
  );
  const idCollision =
    mode === "create" &&
    existingIntentions.some(
      (it) => it.intention_id === builtCandidate.intention_id
    );
  if (idCollision) {
    validationErrors.push(
      `Intention ID '${builtCandidate.intention_id}' already exists.`
    );
  }

  const handleBehaviorChange = (behavior: PlaybackBehavior) => {
    const nextPlayback = { ...draft.playback, behavior };
    if (behavior === "one_shot") {
      nextPlayback.allow_looping = false;
      nextPlayback.repeat_count = null;
      nextPlayback.repeat_anchors = [];
    } else if (behavior === "loop_or_extend") {
      nextPlayback.allow_looping = true;
      nextPlayback.repeat_count = null;
      nextPlayback.repeat_anchors = [];
    } else if (behavior === "repeated_events") {
      nextPlayback.allow_looping = false;
      nextPlayback.repeat_count = nextPlayback.repeat_count ?? 2;
    } else {
      nextPlayback.repeat_count = null;
      nextPlayback.repeat_anchors = [];
    }
    setDraft({ ...draft, playback: nextPlayback });
  };

  const handleAddRepeatAnchor = () => {
    const cur = draft.playback.repeat_anchors || [];
    const nextAnchor: AudioTimingAnchor = {
      kind: "scene_start",
      scene_index: scenes[Math.min(cur.length, Math.max(0, scenes.length - 1))]?.index ?? 1,
      offset_seconds: 0,
    };
    const nextAnchors = [...cur, nextAnchor];
    setDraft({
      ...draft,
      playback: {
        ...draft.playback,
        repeat_anchors: nextAnchors,
        repeat_count: nextAnchors.length >= 2 ? nextAnchors.length : draft.playback.repeat_count,
      },
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (validationErrors.length > 0) return;
    onSave(builtCandidate);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
        data-testid="audio-intention-editor-modal"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {mode === "create" ? "Add Audio Intention" : "Edit Audio Intention"}
            </h3>
            <p className="text-[11px] text-slate-500 font-mono">
              ID: {draft.intention_id}
              {mode === "edit" ? " (preserved)" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 rounded-lg p-1 text-xl leading-none cursor-pointer"
            aria-label="Close modal"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-4 text-xs">
          {submitAttempted && validationErrors.length > 0 && (
            <div
              className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-rose-800 space-y-1"
              data-testid="intention-validation-errors"
            >
              <p className="font-bold">Please fix the following before saving:</p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Category, Prominence, Energy */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Audio Category
              </label>
              <select
                value={draft.asset_type}
                onChange={(e) =>
                  setDraft({ ...draft, asset_type: e.target.value as AudioAssetType })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                data-testid="intention-category-select"
              >
                {AUDIO_ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {AUDIO_CATEGORY_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Relative Prominence
              </label>
              <select
                value={draft.prominence}
                onChange={(e) =>
                  setDraft({ ...draft, prominence: e.target.value as AudioProminence })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                data-testid="intention-prominence-select"
              >
                {AUDIO_PROMINENCES.map((p) => (
                  <option key={p} value={p}>
                    {getProminenceLabel(p)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Energy (Optional)
              </label>
              <select
                value={draft.energy ?? ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    energy: e.target.value ? (e.target.value as AudioEnergy) : null,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
              >
                <option value="">Unspecified</option>
                {AUDIO_ENERGIES.map((en) => (
                  <option key={en} value={en}>
                    {AUDIO_ENERGY_LABELS[en]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Description & Narrative Purpose */}
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Sound Description *
              </label>
              <textarea
                rows={2}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Describe the intended sound or silence naturally (never file paths or technical gain)."
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                data-testid="intention-description-input"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                Creative / Narrative Purpose
              </label>
              <input
                type="text"
                value={draft.narrative_purpose}
                onChange={(e) => setDraft({ ...draft, narrative_purpose: e.target.value })}
                placeholder="Why this sound or silence serves this moment in the story"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                data-testid="intention-purpose-input"
              />
            </div>
          </div>

          {/* Timing Anchor */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/40">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
              Timing Anchor
            </span>
            <AnchorSelector
              anchor={draft.anchor}
              scenes={scenes}
              beatOptions={beatOptions}
              scriptNarration={scriptNarration}
              onChange={(nextAnchor) => setDraft({ ...draft, anchor: nextAnchor })}
            />
          </div>

          {/* Playback & Duration Relationship */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-3 bg-slate-50/40">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
              Playback Behavior &amp; Duration Relationship
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Playback Behavior
                </label>
                <select
                  value={draft.playback.behavior}
                  onChange={(e) =>
                    handleBehaviorChange(e.target.value as PlaybackBehavior)
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                  data-testid="playback-behavior-select"
                >
                  {PLAYBACK_BEHAVIORS.map((b) => (
                    <option key={b} value={b}>
                      {PLAYBACK_BEHAVIOR_LABELS[b]}
                    </option>
                  ))}
                </select>
                {draft.playback.behavior === "silence" && (
                  <p className="text-[10px] text-indigo-700 mt-1">
                    Intentional silence omits adding a cue for this moment; it does not mute overlapping continuous music or ambience layers.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Duration Relationship
                </label>
                <select
                  value={draft.playback.duration_mode}
                  onChange={(e) => {
                    const dm = e.target.value as DurationMode;
                    setDraft({
                      ...draft,
                      playback: {
                        ...draft.playback,
                        duration_mode: dm,
                        target_duration_seconds:
                          dm === "bounded_seconds"
                            ? draft.playback.target_duration_seconds ?? 5.0
                            : null,
                      },
                    });
                  }}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                  data-testid="duration-mode-select"
                >
                  {DURATION_MODES.map((dm) => (
                    <option key={dm} value={dm}>
                      {DURATION_MODE_LABELS[dm]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {draft.playback.duration_mode === "bounded_seconds" && (
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Target Max Duration (seconds)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={300}
                  value={draft.playback.target_duration_seconds ?? 5}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setDraft({
                      ...draft,
                      playback: {
                        ...draft.playback,
                        target_duration_seconds: Number.isFinite(val) ? val : null,
                      },
                    });
                  }}
                  className="w-40 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono text-slate-900 bg-white"
                />
              </div>
            )}

            {draft.playback.behavior === "repeated_events" && (
              <div className="space-y-2.5 rounded-lg bg-white border border-slate-200 p-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                      Repeat Count (2–12)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={draft.playback.repeat_count ?? 2}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setDraft({
                          ...draft,
                          playback: {
                            ...draft.playback,
                            repeat_count: Number.isFinite(val) ? val : 2,
                          },
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                      Repeat Motivation
                    </label>
                    <input
                      type="text"
                      value={draft.playback.repeat_motivation ?? ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          playback: {
                            ...draft.playback,
                            repeat_motivation: e.target.value,
                          },
                        })
                      }
                      placeholder="e.g. Two sequential footsteps along the deck"
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-slate-500 uppercase">
                      Explicit Repeat Anchors ({(draft.playback.repeat_anchors || []).length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddRepeatAnchor}
                      className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-semibold cursor-pointer"
                    >
                      + Add Occurrence Anchor
                    </button>
                  </div>
                  {(draft.playback.repeat_anchors || []).map((ra, rIdx) => (
                    <div
                      key={rIdx}
                      className="rounded border border-slate-200 p-2.5 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-600">
                          Occurrence #{rIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (draft.playback.repeat_anchors || []).filter(
                              (_, i) => i !== rIdx
                            );
                            setDraft({
                              ...draft,
                              playback: {
                                ...draft.playback,
                                repeat_anchors: next,
                                repeat_count: next.length >= 2 ? next.length : 2,
                              },
                            });
                          }}
                          className="text-[10px] text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <AnchorSelector
                        anchor={ra}
                        scenes={scenes}
                        beatOptions={beatOptions}
                        scriptNarration={scriptNarration}
                        allowBroadSpans={false}
                        onChange={(updatedRa) => {
                          const next = (draft.playback.repeat_anchors || []).map((item, i) =>
                            i === rIdx ? updatedRa : item
                          );
                          setDraft({
                            ...draft,
                            playback: { ...draft.playback, repeat_anchors: next },
                          });
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.allow_creative_substitution}
                  onChange={(e) =>
                    setDraft({ ...draft, allow_creative_substitution: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Allow creative substitution if exact factual sound is unavailable</span>
              </label>
            </div>
          </div>

          {/* Optional Search / Matching Descriptors */}
          <details className="rounded-xl border border-slate-200 p-3 bg-slate-50/30">
            <summary className="cursor-pointer font-semibold text-slate-700 select-none">
              Creative Tags &amp; Context Constraints (Optional)
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Identity Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="ocean, waves, shore"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Moods (comma-separated)
                </label>
                <input
                  type="text"
                  value={moodsText}
                  onChange={(e) => setMoodsText(e.target.value)}
                  placeholder="tense, ominous"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Environments (comma-separated)
                </label>
                <input
                  type="text"
                  value={environmentsText}
                  onChange={(e) => setEnvironmentsText(e.target.value)}
                  placeholder="harbor, wooden_deck"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Events (comma-separated)
                </label>
                <input
                  type="text"
                  value={eventsText}
                  onChange={(e) => setEventsText(e.target.value)}
                  placeholder="creaking, impact"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Context Constraints (comma-separated)
                </label>
                <input
                  type="text"
                  value={constraintsText}
                  onChange={(e) => setConstraintsText(e.target.value)}
                  placeholder="historical_19th_century, no_modern_traffic"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono text-slate-900 bg-white"
                />
              </div>
            </div>
          </details>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer shadow-xs"
              data-testid="save-intention-modal-btn"
            >
              {mode === "create" ? "Add Intention" : "Apply Intention Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
