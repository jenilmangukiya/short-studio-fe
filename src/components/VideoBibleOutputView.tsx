"use client";

import type { ReactNode } from "react";
import type { CreativeGenerationMeta, VideoBibleOutput, VideoBibleStepOutput } from "@/lib/types";
import { getEnvironmentTypeLabel } from "@/lib/types";
import { AUDIO_ENERGY_LABELS, getProminenceLabel, parseAudioDirection } from "@/lib/audio";
import { firstSentence, getEnvironmentIcon, getMusicSummary } from "@/lib/video-bible-ui";
import { TechnicalDetails } from "./TechnicalDetails";

interface VideoBibleOutputViewProps {
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  visualStyleSnapshot?: Record<string, unknown> | null;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-bold text-slate-900 mb-2.5">{children}</h3>;
}

function Detail({ label, value }: { label: string; value?: string | string[] | null }) {
  const text = Array.isArray(value) ? value.join(" • ") : value;
  if (!text) return null;
  return (
    <p className="text-xs leading-relaxed text-slate-600">
      <span className="font-semibold text-slate-800">{label}: </span>
      {text}
    </p>
  );
}

function DetailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-bold text-slate-900">{title}</h4>
      {children}
    </div>
  );
}

function getStyleName(snapshot: Record<string, unknown> | null | undefined): string | null {
  for (const key of ["display_name", "name", "id"]) {
    const value = snapshot?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function VideoBibleOutputView({
  output,
  isMock = false,
  isStale = false,
  visualStyleSnapshot,
}: VideoBibleOutputViewProps) {
  if (!output || typeof output !== "object") {
    return <div className="text-xs text-slate-400 italic py-2">Nothing to show yet.</div>;
  }

  const typedOutput = output as VideoBibleStepOutput;
  const vb = (typedOutput.video_bible || typedOutput) as VideoBibleOutput;
  const warnings = Array.isArray(typedOutput.warnings) ? typedOutput.warnings : [];
  const { characters = [], environments = [], objects = [], concepts = [] } = vb.entities ?? {};
  const art = vb.art_direction;
  const palette = art?.primary_palette_hex ?? [];
  const audio = parseAudioDirection(vb.audio_direction);
  const styleName =
    getStyleName(
      visualStyleSnapshot ||
        (typedOutput.visual_style_snapshot as Record<string, unknown> | null | undefined)
    ) ?? art?.style_family;

  return (
    <div className={`space-y-6 ${isStale ? "opacity-60" : ""}`} data-testid="video-bible-overview">
      {warnings.length > 0 && (
        <details className="rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
          <summary className="cursor-pointer px-3.5 py-2.5 font-semibold">
            ⚠️ {warnings.length} {warnings.length === 1 ? "warning" : "warnings"}
          </summary>
          <ul className="list-disc list-inside space-y-1 px-3.5 pb-3">
            {warnings.map((warning, idx) => (
              <li key={idx}>{String(warning)}</li>
            ))}
          </ul>
        </details>
      )}

      {characters.length > 0 && (
        <section>
          <SectionTitle>Who is in the video</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {characters.map((character) => (
              <div key={character.id} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                <div
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-lg font-bold text-indigo-700"
                >
                  {character.name.trim().charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">{character.name}</p>
                  <p className="text-xs text-indigo-700 line-clamp-1">{character.role}</p>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                    {firstSentence(character.visual_anchor)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {environments.length > 0 && (
        <section>
          <SectionTitle>Where it happens</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {environments.map((environment) => (
              <div
                key={environment.id}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <span aria-hidden="true" className="text-2xl">{getEnvironmentIcon(environment)}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 line-clamp-2">{environment.name}</p>
                  {environment.time_of_day && environment.time_of_day !== "unspecified" && (
                    <p className="text-xs text-slate-500 first-letter:uppercase line-clamp-1">
                      {environment.time_of_day.replace(/_/g, " ")}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {objects.length > 0 && (
        <section>
          <SectionTitle>Important things</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {objects.map((object) => (
              <span
                key={object.id}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
              >
                {object.name}
              </span>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle>Look and sound</SectionTitle>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700">
          {styleName && (
            <span className="font-medium">
              <span aria-hidden="true">🎨</span> <span className="capitalize">{styleName.replace(/_/g, " ")}</span>
            </span>
          )}
          {palette.length > 0 && (
            <span className="flex -space-x-1" role="img" aria-label={`Colors: ${palette.join(", ")}`}>
              {palette.map((hex, idx) => (
                <span
                  key={idx}
                  title={hex}
                  className="h-6 w-6 rounded-full border-2 border-white shadow ring-1 ring-black/5"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
          )}
          <span className="font-medium">
            <span aria-hidden="true">🎵</span> {getMusicSummary(audio)}
          </span>
        </div>
      </section>

      <div className="space-y-3">
        <details className="rounded-xl border border-slate-200 bg-white" data-testid="video-bible-more-details">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">More details</summary>
          <div className="space-y-5 border-t border-slate-100 p-4">
            {vb.topic_summary && (
              <DetailGroup title="Summary">
                <p className="text-xs leading-relaxed text-slate-600">{vb.topic_summary}</p>
              </DetailGroup>
            )}
            {characters.map((character) => (
              <DetailGroup key={character.id} title={character.name}>
                <Detail label="Role" value={character.role} />
                <Detail label="Looks" value={character.visual_anchor} />
                <Detail label="Clothes" value={character.apparel_anchor} />
                <Detail label="Must stay the same" value={character.forbidden_mutations} />
              </DetailGroup>
            ))}
            {environments.map((environment) => (
              <DetailGroup key={environment.id} title={environment.name}>
                <Detail
                  label="Type"
                  value={environment.environment_type && getEnvironmentTypeLabel(environment.environment_type)}
                />
                <Detail label="Colours" value={environment.surface_colors} />
                <Detail label="Layout" value={environment.spatial_layout} />
                <Detail label="Lighting" value={environment.lighting_setup} />
                <Detail label="Always there" value={environment.persistent_props} />
              </DetailGroup>
            ))}
            {objects.map((object) => (
              <DetailGroup key={object.id} title={object.name}>
                <Detail label="Looks" value={object.visual_description} />
                <Detail label="Material" value={object.material_and_finish} />
              </DetailGroup>
            ))}
            {concepts.map((concept) => (
              <DetailGroup key={concept.id} title={concept.name}>
                <Detail label="Idea" value={concept.concept_explained} />
                <Detail label="How it is shown" value={concept.visual_analogy} />
              </DetailGroup>
            ))}
            {art && (
              <DetailGroup title="Style">
                <Detail label="Family" value={art.style_family} />
                <Detail label="Texture" value={art.rendering_texture} />
                <Detail label="Lighting" value={art.lighting_philosophy} />
                <Detail label="Colors" value={palette} />
              </DetailGroup>
            )}
            <DetailGroup title="Music and sound">
              <Detail label="Music" value={audio.use_background_music ? "On" : "Off"} />
              {audio.use_background_music &&
                audio.music_cues.map((cue, idx) => (
                  <Detail
                    key={idx}
                    label={cue.section.replace(/_/g, " ")}
                    value={[
                      cue.description,
                      ...cue.moods,
                      ...cue.musical_characteristics,
                      `${AUDIO_ENERGY_LABELS[cue.energy]} energy`,
                      getProminenceLabel(cue.prominence),
                    ].filter(Boolean)}
                  />
                ))}
              <Detail label="Background sounds" value={audio.ambience_approach} />
              <Detail label="Sound effects" value={audio.sound_design_preferences} />
              <Detail label="Sound rules" value={audio.context_constraints.map((rule) => rule.replace(/_/g, " "))} />
            </DetailGroup>
          </div>
        </details>

        <TechnicalDetails
          output={output}
          meta={typedOutput.meta as CreativeGenerationMeta | undefined}
          isMock={isMock}
        />
      </div>
    </div>
  );
}
