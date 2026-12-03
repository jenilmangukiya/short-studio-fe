"use client";

import { useState } from "react";
import type {
  AudioDirection,
  AudioEnergy,
  AudioProminence,
  MusicCueDirection,
  VideoBibleOutput,
  VideoBibleStepOutput,
} from "@/lib/types";
import { getEnvironmentTypeLabel } from "@/lib/types";
import {
  AUDIO_ENERGIES,
  AUDIO_ENERGY_LABELS,
  AUDIO_PROMINENCES,
  getProminenceLabel,
  parseAudioDirection,
} from "@/lib/audio";

interface VideoBibleOutputViewProps {
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  visualStyleSnapshot?: Record<string, unknown> | null;
  onSaveAudioDirection?: (updatedVideoBible: VideoBibleOutput) => Promise<void>;
  isSaving?: boolean;
  isStoryboardAudioDirectionStale?: boolean;
}

function splitCommaList(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function VideoBibleOutputView({
  output,
  isMock = false,
  isStale = false,
  visualStyleSnapshot,
  onSaveAudioDirection,
  isSaving = false,
  isStoryboardAudioDirectionStale = false,
}: VideoBibleOutputViewProps) {
  const [showRaw, setShowRaw] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [isEditingAudio, setIsEditingAudio] = useState(false);
  const [audioDraft, setAudioDraft] = useState<AudioDirection | null>(null);
  const [constraintsInput, setConstraintsInput] = useState("");
  const [audioSaveError, setAudioSaveError] = useState<string | null>(null);
  const [audioSaveNotice, setAudioSaveNotice] = useState<string | null>(null);

  if (!output || typeof output !== "object") {
    return (
      <div className="text-xs text-slate-400 italic py-2">
        No Video Bible output data available.
      </div>
    );
  }

  const typedOutput = output as VideoBibleStepOutput;
  const vb = (typedOutput.video_bible || typedOutput) as VideoBibleOutput;
  const warnings = Array.isArray(typedOutput.warnings) ? (typedOutput.warnings as string[]) : [];
  const meta = typedOutput.meta;

  const styleSnapshot =
    visualStyleSnapshot ||
    ((typedOutput as Record<string, unknown>)?.visual_style_snapshot as Record<string, unknown> | null | undefined);

  const styleDisplayName =
    typeof styleSnapshot?.display_name === "string" && styleSnapshot.display_name.trim()
      ? styleSnapshot.display_name.trim()
      : typeof styleSnapshot?.name === "string" && styleSnapshot.name.trim()
      ? styleSnapshot.name.trim()
      : typeof styleSnapshot?.id === "string" && styleSnapshot.id.trim()
      ? styleSnapshot.id.trim()
      : null;

  const entities = vb.entities || {};
  const environments = entities.environments || [];
  const characters = entities.characters || [];
  const objects = entities.objects || [];
  const concepts = entities.concepts || [];
  const artDirection = vb.art_direction;
  const audioDirection = parseAudioDirection(vb.audio_direction);

  const handleStartEditAudio = () => {
    const parsed = parseAudioDirection(vb.audio_direction);
    setAudioDraft(parsed);
    setConstraintsInput((parsed.context_constraints || []).join(", "));
    setAudioSaveError(null);
    setAudioSaveNotice(null);
    setIsEditingAudio(true);
  };

  const handleCancelEditAudio = () => {
    setIsEditingAudio(false);
    setAudioDraft(null);
    setAudioSaveError(null);
  };

  const handleAddMusicCue = () => {
    if (!audioDraft) return;
    const newCue: MusicCueDirection = {
      section: "entire_video",
      description: "",
      moods: [],
      energy: "low",
      musical_characteristics: [],
      prominence: "background",
      allow_creative_substitution: true,
    };
    setAudioDraft({
      ...audioDraft,
      music_cues: [...audioDraft.music_cues, newCue],
    });
  };

  const handleUpdateMusicCue = (index: number, patch: Partial<MusicCueDirection>) => {
    if (!audioDraft) return;
    setAudioDraft({
      ...audioDraft,
      music_cues: audioDraft.music_cues.map((cue, idx) =>
        idx === index ? { ...cue, ...patch } : cue
      ),
    });
  };

  const handleRemoveMusicCue = (index: number) => {
    if (!audioDraft) return;
    setAudioDraft({
      ...audioDraft,
      music_cues: audioDraft.music_cues.filter((_, idx) => idx !== index),
    });
  };

  const draftWarnings: string[] = [];
  if (audioDraft) {
    if (!audioDraft.use_background_music && audioDraft.music_cues.length > 0) {
      draftWarnings.push(
        "Background music is disabled while music cues are still defined. Clear music cues or enable background music."
      );
    }
    audioDraft.music_cues.forEach((cue, idx) => {
      const low = (cue.description || "").toLowerCase();
      if ([".mp3", ".wav", ".ogg", ".flac", ".m4a"].some((ext) => low.includes(ext))) {
        draftWarnings.push(
          `Music cue #${idx + 1} mentions an audio filename. Describe musical mood and texture instead.`
        );
      }
    });
  }

  const handleSaveAudio = async () => {
    if (!onSaveAudioDirection || !audioDraft) return;
    setAudioSaveError(null);
    try {
      const nextAudioDirection: AudioDirection = {
        // Preserve TTS voice fields verbatim so edits remain audio_direction_only
        voice_identifier: audioDirection.voice_identifier,
        default_speech_speed: audioDirection.default_speech_speed,
        use_background_music: audioDraft.use_background_music,
        music_cues: audioDraft.use_background_music ? audioDraft.music_cues : [],
        ambience_approach: audioDraft.ambience_approach.trim(),
        sound_design_preferences: audioDraft.sound_design_preferences.trim(),
        context_constraints: splitCommaList(constraintsInput),
      };

      const updatedVb: VideoBibleOutput = {
        ...vb,
        audio_direction: nextAudioDirection,
      };
      await onSaveAudioDirection(updatedVb);
      setIsEditingAudio(false);
      setAudioDraft(null);
      setAudioSaveNotice(
        "Creative audio direction saved. Existing images and narration were preserved; Storyboard is now marked audio_direction_stale for review or regeneration."
      );
    } catch (err) {
      setAudioSaveError(err instanceof Error ? err.message : "Failed to save audio direction.");
    }
  };

  return (
    <div className={`space-y-4 ${isStale ? "opacity-60" : ""}`}>
      {/* Warnings Box */}
      {warnings.length > 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-900">
          <div className="font-bold flex items-center gap-1.5 mb-1.5 text-amber-800">
            <span>⚠️</span> Generation Warnings ({warnings.length}):
          </div>
          <ul className="list-disc list-inside space-y-1 text-amber-800">
            {warnings.map((warning, idx) => (
              <li key={idx}>{String(warning)}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Video Bible Card */}
      <div className="space-y-4 bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-sm text-slate-900">Video Bible (Production Blueprint)</span>
            {vb.bible_id && (
              <span className="font-mono text-[10px] text-slate-400">ID: {vb.bible_id}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span>{environments.length} {environments.length === 1 ? "Env" : "Envs"}</span>
            <span>•</span>
            <span>{characters.length} {characters.length === 1 ? "Character" : "Characters"}</span>
            <span>•</span>
            <span>{objects.length} {objects.length === 1 ? "Object" : "Objects"}</span>
          </div>
        </div>

        {/* Topic Summary */}
        {vb.topic_summary && (
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Production Scope & Summary
            </span>
            <p className="text-slate-800 leading-relaxed">{vb.topic_summary}</p>
          </div>
        )}

        {/* Environments Section */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Environments & Settings ({environments.length})
            </span>
          </div>

          {environments.length === 0 ? (
            <p className="text-xs text-slate-400 italic">No environments defined.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {environments.map((env) => (
                <div
                  key={env.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">{env.name}</h4>
                      <span className="font-mono text-[10px] text-slate-400">{env.id}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {env.environment_type && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {getEnvironmentTypeLabel(env.environment_type)}
                        </span>
                      )}
                      {env.time_of_day && env.time_of_day !== "unspecified" && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200 capitalize">
                          {env.time_of_day.replace(/_/g, " ")}
                        </span>
                      )}
                    </div>
                  </div>

                  {env.spatial_layout && (
                    <div className="text-[11px] leading-relaxed">
                      <span className="font-semibold text-slate-500 block text-[10px] uppercase tracking-wider">
                        Spatial Layout:
                      </span>
                      <p className="text-slate-700">{env.spatial_layout}</p>
                    </div>
                  )}

                  {env.lighting_setup && (
                    <div className="text-[11px] leading-relaxed">
                      <span className="font-semibold text-slate-500 block text-[10px] uppercase tracking-wider">
                        Lighting Setup:
                      </span>
                      <p className="text-slate-700">{env.lighting_setup}</p>
                    </div>
                  )}

                  {env.persistent_props && env.persistent_props.length > 0 && (
                    <div className="pt-1 border-t border-slate-200/60">
                      <span className="font-semibold text-slate-500 block text-[10px] uppercase tracking-wider mb-1">
                        Persistent World Props:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {env.persistent_props.map((prop, pIdx) => (
                          <span
                            key={pIdx}
                            className="inline-flex items-center px-1.5 py-0.5 rounded bg-white text-slate-700 border border-slate-200 text-[10px]"
                          >
                            {prop}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Characters Section (if any) */}
        {characters.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Characters & Protagonists ({characters.length})
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {characters.map((char) => (
                <div
                  key={char.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">{char.name}</h4>
                      <span className="text-[10px] text-indigo-700 font-medium">{char.role}</span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">{char.id}</span>
                  </div>

                  {char.visual_anchor && (
                    <div className="text-[11px] leading-relaxed">
                      <span className="font-semibold text-slate-500 block text-[10px] uppercase tracking-wider">
                        Visual Anchor:
                      </span>
                      <p className="text-slate-700">{char.visual_anchor}</p>
                    </div>
                  )}

                  {char.apparel_anchor && (
                    <div className="text-[11px] leading-relaxed">
                      <span className="font-semibold text-slate-500 block text-[10px] uppercase tracking-wider">
                        Apparel & Clothing:
                      </span>
                      <p className="text-slate-700">{char.apparel_anchor}</p>
                    </div>
                  )}

                  {char.forbidden_mutations && char.forbidden_mutations.length > 0 && (
                    <div className="pt-1 border-t border-slate-200/60">
                      <span className="font-semibold text-rose-600 block text-[10px] uppercase tracking-wider mb-1">
                        Forbidden Mutations:
                      </span>
                      <ul className="list-disc list-inside text-[10px] text-slate-600 space-y-0.5">
                        {char.forbidden_mutations.map((mut, mIdx) => (
                          <li key={mIdx}>{mut}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Objects and Concepts (if any) */}
        {(objects.length > 0 || concepts.length > 0) && (
          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Objects & Props */}
            {objects.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Objects & Key Props ({objects.length})
                </span>
                <div className="space-y-1.5">
                  {objects.map((obj) => (
                    <div
                      key={obj.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">{obj.name}</span>
                        <span className="font-mono text-[10px] text-slate-400">{obj.id}</span>
                      </div>
                      <p className="text-slate-600 text-[11px]">{obj.visual_description}</p>
                      {obj.material_and_finish && (
                        <p className="text-[10px] text-slate-400">
                          <span className="font-semibold">Finish:</span> {obj.material_and_finish}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Concepts & Diagrams */}
            {concepts.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Concepts & Diagrams ({concepts.length})
                </span>
                <div className="space-y-1.5">
                  {concepts.map((cp) => (
                    <div
                      key={cp.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">{cp.name}</span>
                        <span className="font-mono text-[10px] text-slate-400">{cp.id}</span>
                      </div>
                      <p className="text-slate-700 text-[11px] font-medium">{cp.concept_explained}</p>
                      {cp.visual_analogy && (
                        <p className="text-[10px] text-indigo-700 italic">
                          <span className="font-semibold">Analogy:</span> {cp.visual_analogy}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Art Direction Section */}
        {artDirection && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Art Direction & Aesthetic Constraints
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
              {artDirection.style_family && (
                <div className="rounded-lg bg-slate-50 p-2 border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-400 block uppercase">Family:</span>
                  <span className="font-bold text-slate-800">{artDirection.style_family}</span>
                </div>
              )}
              {styleDisplayName && (
                <div className="rounded-lg bg-slate-50 p-2 border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-400 block uppercase">Style Snapshot:</span>
                  <span className="font-bold text-slate-800">{styleDisplayName}</span>
                </div>
              )}
              {artDirection.rendering_texture && (
                <div className="rounded-lg bg-slate-50 p-2 border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-400 block uppercase">Texture:</span>
                  <span className="font-medium text-slate-800">{artDirection.rendering_texture}</span>
                </div>
              )}
              {artDirection.lighting_philosophy && (
                <div className="rounded-lg bg-slate-50 p-2 border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-400 block uppercase">Lighting:</span>
                  <span className="font-medium text-slate-800">{artDirection.lighting_philosophy}</span>
                </div>
              )}
            </div>

            {/* Primary Palette */}
            {artDirection.primary_palette_hex && artDirection.primary_palette_hex.length > 0 && (
              <div className="pt-1 flex items-center gap-2">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">Palette:</span>
                <div className="flex items-center gap-1.5">
                  {artDirection.primary_palette_hex.map((hex, hIdx) => (
                    <span
                      key={hIdx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 text-[10px] font-mono text-slate-700 bg-white shadow-2xs"
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full border border-black/10 shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                      <span>{hex}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Canonical Audio Direction Section */}
        <div
          className="pt-3 border-t border-slate-100 space-y-3"
          data-testid="video-bible-audio-direction"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Creative Audio Direction
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Overall creative guidance for music, ambience, and sound design — not the final mixed soundtrack or resolved files.
              </p>
            </div>
            {onSaveAudioDirection && !isStale && !isEditingAudio && (
              <button
                type="button"
                onClick={handleStartEditAudio}
                disabled={isSaving}
                className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50 self-start sm:self-center"
                data-testid="edit-audio-direction-btn"
              >
                Edit Audio Direction
              </button>
            )}
          </div>

          {isStoryboardAudioDirectionStale && (
            <div
              className="rounded-lg bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900 space-y-1"
              data-testid="vb-audio-direction-stale-notice"
            >
              <p className="font-bold text-amber-950">
                Storyboard Audio Intentions Are Outdated (audio_direction_stale)
              </p>
              <p className="text-amber-800">
                Existing images and narration remain intact. Open the Storyboard step to review audio intentions or run Storyboard regeneration explicitly.
              </p>
            </div>
          )}

          {audioSaveNotice && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start justify-between gap-2">
              <span>{audioSaveNotice}</span>
              <button
                type="button"
                onClick={() => setAudioSaveNotice(null)}
                className="text-emerald-600 hover:text-emerald-800 font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>
          )}

          {/* Read-only Voiceover Synthesis Context */}
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Voiceover TTS (Read-Only):
              </span>
              <span className="font-mono text-slate-700">
                Voice: <strong>{audioDirection.voice_identifier}</strong>
              </span>
              <span className="font-mono text-slate-700">
                Speed: <strong>{audioDirection.default_speech_speed.toFixed(2)}x</strong>
              </span>
            </div>
            <span className="text-[10px] text-slate-400">
              Preserved automatically on creative audio edits
            </span>
          </div>

          {!isEditingAudio ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    audioDirection.use_background_music
                      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                      : "bg-slate-100 text-slate-700 border-slate-300"
                  }`}
                >
                  {audioDirection.use_background_music
                    ? "Background Music: Enabled"
                    : "Background Music: Disabled (Intentional Silence / Ambience Only)"}
                </span>
              </div>

              {audioDirection.use_background_music && (
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Musical Cues ({audioDirection.music_cues.length})
                  </span>
                  {audioDirection.music_cues.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      No specific music cues defined in Video Bible.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {audioDirection.music_cues.map((cue, cIdx) => (
                        <div
                          key={cIdx}
                          className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 capitalize">
                              {cue.section.replace(/_/g, " ")}
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                                {AUDIO_ENERGY_LABELS[cue.energy]} energy
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px]">
                                {cue.prominence}
                              </span>
                            </div>
                          </div>
                          {cue.description && (
                            <p className="text-[11px] text-slate-700 leading-relaxed">
                              {cue.description}
                            </p>
                          )}
                          {(cue.moods.length > 0 || cue.musical_characteristics.length > 0) && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {cue.moods.map((m, mIdx) => (
                                <span
                                  key={`mood-${mIdx}`}
                                  className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-600"
                                >
                                  {m}
                                </span>
                              ))}
                              {cue.musical_characteristics.map((ch, chIdx) => (
                                <span
                                  key={`char-${chIdx}`}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50/70 border border-indigo-100 text-[10px] text-indigo-700"
                                >
                                  {ch}
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-500">
                            Creative substitution:{" "}
                            <strong>
                              {cue.allow_creative_substitution ? "Allowed" : "Restricted"}
                            </strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Ambience Approach
                  </span>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    {audioDirection.ambience_approach || (
                      <span className="text-slate-400 italic">Not specified</span>
                    )}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Sound Design Preferences
                  </span>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    {audioDirection.sound_design_preferences || (
                      <span className="text-slate-400 italic">Not specified</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Acoustic Context Constraints
                </span>
                {audioDirection.context_constraints.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">
                    No context constraints specified.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {audioDirection.context_constraints.map((c, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-mono text-amber-900"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            audioDraft && (
              <div
                className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-4 space-y-4 text-xs"
                data-testid="video-bible-audio-editor"
              >
                <div className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 text-[11px] text-blue-900">
                  Saving creative audio direction preserves existing images and narration, and marks storyboard audio intentions, render, and subtitles stale for review or regeneration. Full storyboard regeneration is never triggered automatically.
                </div>

                {audioSaveError && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-rose-800">
                    {audioSaveError}
                  </div>
                )}

                {draftWarnings.length > 0 && (
                  <div className="rounded-lg bg-amber-50 border border-amber-300 p-2.5 text-[11px] text-amber-900 space-y-1">
                    {draftWarnings.map((w, i) => (
                      <p key={i}>⚠️ {w}</p>
                    ))}
                  </div>
                )}

                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={audioDraft.use_background_music}
                    onChange={(e) =>
                      setAudioDraft({
                        ...audioDraft,
                        use_background_music: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Use Background Music</span>
                </label>

                {audioDraft.use_background_music && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Musical Cues ({audioDraft.music_cues.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleAddMusicCue}
                        className="px-2.5 py-1 rounded-md bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-[11px] font-semibold cursor-pointer"
                      >
                        + Add Music Cue
                      </button>
                    </div>

                    {audioDraft.music_cues.map((cue, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700">
                            Music Cue #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveMusicCue(idx)}
                            className="text-[11px] text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                              Narrative Scope
                            </label>
                            <input
                              type="text"
                              value={cue.section}
                              onChange={(e) =>
                                handleUpdateMusicCue(idx, { section: e.target.value })
                              }
                              placeholder="entire_video, opening, climax..."
                              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                              Energy
                            </label>
                            <select
                              value={cue.energy}
                              onChange={(e) =>
                                handleUpdateMusicCue(idx, {
                                  energy: e.target.value as AudioEnergy,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                            >
                              {AUDIO_ENERGIES.map((en) => (
                                <option key={en} value={en}>
                                  {AUDIO_ENERGY_LABELS[en]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                              Prominence
                            </label>
                            <select
                              value={cue.prominence}
                              onChange={(e) =>
                                handleUpdateMusicCue(idx, {
                                  prominence: e.target.value as AudioProminence,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                            >
                              {AUDIO_PROMINENCES.map((p) => (
                                <option key={p} value={p}>
                                  {getProminenceLabel(p)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                            Musical Mood &amp; Texture Description
                          </label>
                          <textarea
                            rows={2}
                            value={cue.description}
                            onChange={(e) =>
                              handleUpdateMusicCue(idx, { description: e.target.value })
                            }
                            placeholder="Restrained dark ambient synth with slow tension build, no vocals"
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                              Moods (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={cue.moods.join(", ")}
                              onChange={(e) =>
                                handleUpdateMusicCue(idx, {
                                  moods: splitCommaList(e.target.value),
                                })
                              }
                              placeholder="mysterious, tense, contemplative"
                              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                              Musical Characteristics (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={cue.musical_characteristics.join(", ")}
                              onChange={(e) =>
                                handleUpdateMusicCue(idx, {
                                  musical_characteristics: splitCommaList(e.target.value),
                                })
                              }
                              placeholder="minimal ambient drone, soft piano, no vocals"
                              className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                            />
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cue.allow_creative_substitution}
                            onChange={(e) =>
                              handleUpdateMusicCue(idx, {
                                allow_creative_substitution: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <span>Allow creative musical substitution if exact mood match is unavailable</span>
                        </label>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                      Ambience Approach
                    </label>
                    <textarea
                      rows={2}
                      value={audioDraft.ambience_approach}
                      onChange={(e) =>
                        setAudioDraft({
                          ...audioDraft,
                          ambience_approach: e.target.value,
                        })
                      }
                      placeholder="Sparse harbor wind and distant creaking timber; or 'none' for silence"
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                      Sound Design Preferences
                    </label>
                    <textarea
                      rows={2}
                      value={audioDraft.sound_design_preferences}
                      onChange={(e) =>
                        setAudioDraft({
                          ...audioDraft,
                          sound_design_preferences: e.target.value,
                        })
                      }
                      placeholder="Restrained factual sound effects; prioritize narration clarity"
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                    Context Constraints (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={constraintsInput}
                    onChange={(e) => setConstraintsInput(e.target.value)}
                    placeholder="historical_19th_century, no_modern_traffic, abandoned_no_voices"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono text-slate-900 bg-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-indigo-100">
                  <button
                    type="button"
                    onClick={handleCancelEditAudio}
                    disabled={isSaving}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAudio}
                    disabled={isSaving}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    data-testid="save-audio-direction-btn"
                  >
                    {isSaving ? "Saving..." : "Save Audio Direction"}
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>

      {/* Details & Metadata Accordion */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setDetailsOpen(!detailsOpen)}
          className="w-full flex items-center justify-between px-3 py-2 bg-slate-100 hover:bg-slate-200/80 cursor-pointer transition select-none text-left"
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Details & Metadata</span>
            {isMock && (
              <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                Mock
              </span>
            )}
          </div>
          <span className="text-slate-500 font-mono text-xs">
            {detailsOpen ? "▲ Hide details" : "▼ Show details"}
          </span>
        </button>

        {detailsOpen && (
          <div className="p-3.5 space-y-3 bg-white border-t border-slate-200">
            {meta ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                {typeof meta.latency_seconds === "number" && (
                  <div>
                    <span className="text-slate-400 block">Latency:</span>
                    <span className="font-medium text-slate-800">{meta.latency_seconds.toFixed(2)}s</span>
                  </div>
                )}
                {typeof meta.provider === "string" && (
                  <div>
                    <span className="text-slate-400 block">Provider:</span>
                    <span className="font-medium text-slate-800">{meta.provider}</span>
                  </div>
                )}
                {typeof meta.model === "string" && (
                  <div>
                    <span className="text-slate-400 block">Model:</span>
                    <span className="font-medium text-slate-800">{meta.model}</span>
                  </div>
                )}
                {typeof meta.prompt_version === "string" && (
                  <div>
                    <span className="text-slate-400 block">Prompt Version:</span>
                    <span className="font-medium text-slate-800">{meta.prompt_version}</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-400 italic text-xs">No generation metadata available.</p>
            )}

            {/* Raw JSON toggle */}
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRaw(!showRaw)}
                className="text-[11px] font-mono text-slate-500 hover:text-slate-700 underline cursor-pointer"
              >
                {showRaw ? "Hide raw JSON" : "View raw output payload"}
              </button>
              {showRaw && (
                <div className="mt-2 p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto max-h-60">
                  <pre>{JSON.stringify(output, null, 2)}</pre>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
