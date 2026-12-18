import type { ImageItem, ImageRevision } from "./types";

type ImageRevisionFields = Pick<
  ImageItem,
  "image_revision_id" | "revisions" | "edit_history" | "reused_dependents"
>;

type BeatIdentity = { id?: string; beat_id?: string };

export function getCurrentEditingItem<T extends BeatIdentity>(
  items: readonly T[],
  selected: T | null
): T | null {
  if (!selected) return null;
  const selectedId = selected.beat_id || selected.id;
  return items.find((item) => (item.beat_id || item.id) === selectedId) || selected;
}

export function readImageRevisionFields(raw: Record<string, unknown>): ImageRevisionFields {
  const revisions: ImageRevision[] = Array.isArray(raw.revisions)
    ? raw.revisions.flatMap((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) return [];
        const revision = value as Record<string, unknown>;
        if (typeof revision.image_revision_id !== "string") return [];
        return [{
          image_revision_id: revision.image_revision_id,
          file: typeof revision.file === "string" ? revision.file : null,
          saved_at: typeof revision.saved_at === "string" ? revision.saved_at : undefined,
        }];
      })
    : [];

  const editHistory = Array.isArray(raw.edit_history)
    ? raw.edit_history.flatMap((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) return [];
        const entry = value as Record<string, unknown>;
        return [{
          request_id: typeof entry.request_id === "string" ? entry.request_id : undefined,
          feedback: typeof entry.feedback === "string" ? entry.feedback : undefined,
          prompt: typeof entry.prompt === "string" ? entry.prompt : undefined,
          image_revision_id: typeof entry.image_revision_id === "string" ? entry.image_revision_id : undefined,
        }];
      })
    : [];

  return {
    image_revision_id:
      typeof raw.image_revision_id === "string" ? raw.image_revision_id : undefined,
    revisions: revisions.length ? revisions : undefined,
    edit_history: editHistory.length ? editHistory : undefined,
    reused_dependents: Array.isArray(raw.reused_dependents)
      ? raw.reused_dependents.filter((value): value is string => typeof value === "string")
      : undefined,
  };
}
