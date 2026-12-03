import { api, formatErrorMessage } from "./api.ts";
import { ObjectUrlRegistry, objectUrlRegistry } from "./object-url.ts";

export type AudioPreviewStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "error";

export interface AudioPreviewSnapshot {
  activeAssetId: string | null;
  status: AudioPreviewStatus;
  objectUrl: string | null;
  currentTime: number;
  duration: number;
  error: string | null;
}

export type AudioPreviewFetcher = (
  assetId: string,
  signal?: AbortSignal
) => Promise<Blob>;

/**
 * Coordinates single-active-preview authenticated audio playback across library
 * and storyboard views without downloading recordings until playback is requested.
 */
export class AudioPreviewController {
  private fetcher: AudioPreviewFetcher;
  private registry: ObjectUrlRegistry;
  private abortController: AbortController | null = null;
  private activeBlob: Blob | null = null;
  private requestSeq = 0;
  private listeners = new Set<() => void>();

  private state: AudioPreviewSnapshot = {
    activeAssetId: null,
    status: "idle",
    objectUrl: null,
    currentTime: 0,
    duration: 0,
    error: null,
  };

  constructor(
    fetcher: AudioPreviewFetcher = (id, sig) => api.audioLibrary.getPreviewBlob(id, sig),
    registry: ObjectUrlRegistry = objectUrlRegistry
  ) {
    this.fetcher = fetcher;
    this.registry = registry;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): AudioPreviewSnapshot => {
    return this.state;
  };

  private setState(patch: Partial<AudioPreviewSnapshot>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private cancelInFlight() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  private releaseActiveBlob() {
    if (this.activeBlob) {
      this.registry.release(this.activeBlob);
      this.activeBlob = null;
    }
  }

  /**
   * Request playback for `assetId`. Cancels any previous in-flight preview fetch,
   * revokes the previous blob URL when switching assets, and fetches via bearer auth.
   */
  async requestPlay(
    assetId: string,
    knownDurationSeconds: number = 0
  ): Promise<void> {
    const cleanId = assetId.trim();
    if (!cleanId) return;

    // If same asset is already loaded and paused, just resume
    if (
      this.state.activeAssetId === cleanId &&
      this.state.objectUrl &&
      this.state.status === "paused"
    ) {
      this.setState({ status: "playing", error: null });
      return;
    }

    // If same asset is already playing, pause it
    if (
      this.state.activeAssetId === cleanId &&
      this.state.status === "playing"
    ) {
      this.setState({ status: "paused" });
      return;
    }

    // Switching recordings or retrying: cancel outdated request and release prior blob
    this.cancelInFlight();
    this.releaseActiveBlob();

    const seq = ++this.requestSeq;
    const controller = new AbortController();
    this.abortController = controller;

    this.setState({
      activeAssetId: cleanId,
      status: "loading",
      objectUrl: null,
      currentTime: 0,
      duration: knownDurationSeconds > 0 ? knownDurationSeconds : 0,
      error: null,
    });

    try {
      const blob = await this.fetcher(cleanId, controller.signal);

      // Ignore stale resolution if superseded or aborted
      if (seq !== this.requestSeq || controller.signal.aborted) {
        return;
      }

      if (!blob || blob.size === 0) {
        this.setState({
          status: "error",
          objectUrl: null,
          error: "Audio preview returned an empty response.",
        });
        return;
      }

      const url = this.registry.acquire(blob);
      this.activeBlob = blob;
      this.abortController = null;

      this.setState({
        activeAssetId: cleanId,
        status: "playing",
        objectUrl: url,
        currentTime: 0,
        error: null,
      });
    } catch (err) {
      if (
        seq !== this.requestSeq ||
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        return;
      }
      this.abortController = null;
      this.setState({
        activeAssetId: cleanId,
        status: "error",
        objectUrl: null,
        error: formatErrorMessage(err),
      });
    }
  }

  pause(assetId?: string) {
    if (assetId && this.state.activeAssetId !== assetId.trim()) return;
    if (this.state.status === "playing") {
      this.setState({ status: "paused" });
    }
  }

  resume(assetId?: string) {
    if (assetId && this.state.activeAssetId !== assetId.trim()) return;
    if (this.state.status === "paused" && this.state.objectUrl) {
      this.setState({ status: "playing", error: null });
    }
  }

  seek(timeSeconds: number) {
    const safe = Number.isFinite(timeSeconds) ? Math.max(0, timeSeconds) : 0;
    this.setState({ currentTime: safe });
  }

  syncMediaTime(currentTime: number, duration?: number) {
    const patch: Partial<AudioPreviewSnapshot> = {
      currentTime: Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0,
    };
    if (duration !== undefined && Number.isFinite(duration) && duration > 0) {
      patch.duration = duration;
    }
    this.setState(patch);
  }

  markEnded() {
    this.setState({
      status: "paused",
      currentTime: 0,
    });
  }

  markPlaybackError(message: string) {
    this.setState({
      status: "error",
      error: message,
    });
  }

  stop() {
    this.requestSeq++;
    this.cancelInFlight();
    this.releaseActiveBlob();
    this.setState({
      activeAssetId: null,
      status: "idle",
      objectUrl: null,
      currentTime: 0,
      duration: 0,
      error: null,
    });
  }
}

export const audioPreviewController = new AudioPreviewController();
