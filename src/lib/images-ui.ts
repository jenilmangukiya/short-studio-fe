import type { ImageItem, StoryboardScene } from "./types";

type PictureIdentity = Pick<ImageItem, "index" | "id" | "beat_id" | "order">;
type PlannedScene = Pick<StoryboardScene, "index" | "visual_beats">;

/** "Scene 2", or "Scene 2, image 1 of 3" when the scene has several images. */
export function getImageLabel(item: PictureIdentity, items: readonly PictureIdentity[]): string {
  const inScene = items.filter((other) => other.index === item.index);
  if (inScene.length < 2) return `Scene ${item.index}`;
  const key = item.beat_id || item.id;
  const position = inScene.findIndex((other) =>
    key ? (other.beat_id || other.id) === key : other.order === item.order
  );
  return position < 0
    ? `Scene ${item.index}`
    : `Scene ${item.index}, image ${position + 1} of ${inScene.length}`;
}

/** Plain scene names for the images that share another image's file. */
export function getImageLabelsByIds(ids: readonly string[], items: readonly PictureIdentity[]): string[] {
  const labels = ids.flatMap((id) => {
    const item = items.find((other) => other.beat_id === id || other.id === id);
    return item ? [getImageLabel(item, items)] : [];
  });
  return [...new Set(labels)];
}

/** How many images are ready. A scene can need more than one image. */
export function getImageProgress(
  items: readonly Pick<ImageItem, "status">[],
  scenes?: readonly PlannedScene[]
): { ready: number; total: number; percent: number } {
  const planned = (scenes ?? []).reduce((sum, scene) => sum + (scene.visual_beats?.length || 1), 0);
  const ready = items.filter((item) => item.status === "ok").length;
  const total = Math.max(planned, items.length);
  return { ready, total, percent: total ? Math.round((ready / total) * 100) : 0 };
}
