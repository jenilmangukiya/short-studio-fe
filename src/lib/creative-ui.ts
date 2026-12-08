import type {
  CreativeDirectionOutput,
  CreativeGenerationMeta,
  CreativePackageOutput,
  ScriptContent,
  StepOut,
  VideoDurationMode,
} from "./types";

export interface CreativeParts {
  sourceStep: StepOut | null;
  package: CreativePackageOutput | null;
  script: ScriptContent | null;
  creativeDirection: CreativeDirectionOutput | null;
}

export interface CreativeDurationSummary {
  requestedMode: VideoDurationMode;
  requestedTarget: number | null;
  resolvedTarget: number | null;
  estimatedNarration: number | null;
  creativeStatus: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isCurrentOutput(step: StepOut | undefined): boolean {
  return step?.status === "done" || step?.status === "awaiting_approval";
}

function getMeta(output: unknown): Record<string, unknown> | null {
  return asRecord(asRecord(output)?.meta);
}

function getLegacyScript(output: unknown): ScriptContent | null {
  const record = asRecord(output);
  const nested = asRecord(record?.script);
  const script = nested ?? record;
  return script && typeof script.narration === "string" ? (script as ScriptContent) : null;
}

function getLegacyCreativeDirection(output: unknown): CreativeDirectionOutput | null {
  const record = asRecord(output);
  const nested = asRecord(record?.creative_direction);
  const direction = nested ?? record;
  return direction && typeof direction.format_archetype === "string"
    ? (direction as unknown as CreativeDirectionOutput)
    : null;
}

export function getCreativePackage(output: unknown): CreativePackageOutput | null {
  const record = asRecord(output);
  const script = asRecord(record?.script);
  const direction = asRecord(record?.creative_direction);
  if (!record || !script || !direction || typeof script.narration !== "string") return null;
  return record as unknown as CreativePackageOutput;
}

/** Read a unified package first, then the persisted legacy pair without rewriting it. */
export function getCreativeParts(steps: StepOut[]): CreativeParts {
  const creativeStep = steps.find((step) => step.name === "creative") ?? null;
  const creativePackage = getCreativePackage(creativeStep?.output);
  if (creativeStep && creativePackage) {
    return {
      sourceStep: creativeStep,
      package: creativePackage,
      script: creativePackage.script,
      creativeDirection: creativePackage.creative_direction,
    };
  }

  const scriptStep = steps.find((step) => step.name === "script") ?? null;
  const directionStep = steps.find((step) => step.name === "creative_direction") ?? null;
  return {
    sourceStep: directionStep ?? scriptStep,
    package: null,
    script: getLegacyScript(scriptStep?.output),
    creativeDirection: getLegacyCreativeDirection(directionStep?.output),
  };
}

export function getNarrationFromSteps(steps: StepOut[]): string {
  return getCreativeParts(steps).script?.narration ?? "";
}

export function getCreativeDurationSummary(
  steps: StepOut[],
  durationMode: VideoDurationMode = "auto",
  targetDuration: number | null = null
): CreativeDurationSummary {
  const parts = getCreativeParts(steps);
  const creativeStatus = parts.sourceStep?.status ?? null;
  const currentCreative = isCurrentOutput(parts.sourceStep ?? undefined);
  const direction = parts.creativeDirection;
  const packageMeta = parts.package?.meta as CreativeGenerationMeta | undefined;
  const scriptStep = steps.find((step) => step.name === "script");
  const scriptMeta = getMeta(scriptStep?.output);

  const resolvedFromOutput = direction?.resolved_target_duration ?? direction?.recommended_duration_seconds;
  const resolvedTarget = durationMode === "manual"
    ? targetDuration
    : currentCreative && typeof resolvedFromOutput === "number"
    ? resolvedFromOutput
    : null;

  const estimateFromOutput = parts.package
    ? packageMeta?.estimated_duration_seconds
    : scriptMeta?.estimated_duration_seconds;
  const estimateIsCurrent = parts.package
    ? currentCreative
    : isCurrentOutput(scriptStep);
  const estimatedNarration = estimateIsCurrent && typeof estimateFromOutput === "number"
    ? estimateFromOutput
    : null;

  return {
    requestedMode: durationMode,
    requestedTarget: durationMode === "manual" ? targetDuration : null,
    resolvedTarget,
    estimatedNarration,
    creativeStatus,
  };
}

/** Build the package-aware edit body accepted by the backend. */
export function buildCreativePackageEdit(
  creativePackage: CreativePackageOutput,
  scriptPatch: Partial<ScriptContent>
): Pick<CreativePackageOutput, "script" | "creative_direction"> {
  return {
    script: { ...creativePackage.script, ...scriptPatch },
    creative_direction: creativePackage.creative_direction,
  };
}
