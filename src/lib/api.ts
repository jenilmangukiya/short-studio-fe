import { getToken, removeToken } from "./auth.ts";
import { FIRST_PAGE, videoListQuery, type VideoListView } from "./video-list.ts";
import type {
  User,
  UserCreate,
  Token,
  Channel,
  ChannelCreate,
  ChannelUpdate,
  VideoSummary,
  VideoDetail,
  VideoCreate,
  VideoListOut,
  PublishDetailsOut,
  JobOut,
  AudioRegenerateRequest,
  AudioPlanRegenerateRequest,
  AudioLibraryAssetOut,
  AudioLibraryListOut,
  AudioLibraryListParams,
  StepRevision,
  SubtitleData,
  SubtitleStyleOut,
  VisualStyleId,
  VisualStylesListOut,
  ApiValidationError,
  ApiErrorResponse,
} from "./types.ts";

export class ApiError extends Error {
  status: number;
  detail: string | ApiValidationError[];

  constructor(status: number, message: string, detail: string | ApiValidationError[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

/**
 * Format any API error into a friendly, readable string for users.
 * Handles 422 validation array of objects and 409 conflict messages nicely.
 */
export function formatErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (typeof err.detail === "string") {
      if (err.status === 409) {
        if (err.detail.toLowerCase().includes("already running")) {
          return "A pipeline step is currently running. Please wait for it to finish.";
        }
        if (err.detail.toLowerCase().includes("already started")) {
          return "This video pipeline has already been started.";
        }
        if (err.detail.toLowerCase().includes("exists")) {
          return "An item with this name already exists on this platform.";
        }
        if (err.detail.toLowerCase().includes("done")) {
          return "All steps are already completed.";
        }
      }
      if (err.status === 401) {
        return "Invalid email or password.";
      }
      return err.detail;
    }

    if (Array.isArray(err.detail)) {
      return err.detail
        .map((d) => {
          const loc = d.loc ? d.loc.filter((l) => l !== "body").join(".") : "";
          return loc ? `${loc}: ${d.msg}` : d.msg;
        })
        .join("; ");
    }

    return err.message;
  }

  if (err instanceof Error) {
    return err.message;
  }

  return "An unexpected error occurred.";
}

interface FetchOptions extends RequestInit {
  skipAuth?: boolean;
}

async function request<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { skipAuth, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);

  if (!skipAuth) {
    const token = getToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const response = await fetch(path, {
    ...rest,
    headers,
  });

  if (response.status === 401 && !skipAuth && path !== "/api/auth/login") {
    removeToken();
    if (typeof window !== "undefined") {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    }
    throw new ApiError(401, "Session expired. Please log in again.", "Unauthorized");
  }

  if (!response.ok) {
    let errorDetail: string | ApiValidationError[] = response.statusText;
    let message = `Request failed with status ${response.status}`;

    try {
      const errorJson = (await response.json()) as ApiErrorResponse;
      if (errorJson?.detail) {
        errorDetail = errorJson.detail;
        if (typeof errorDetail === "string") {
          message = errorDetail;
        } else if (Array.isArray(errorDetail)) {
          message = errorDetail.map((d) => d.msg).join(", ");
        }
      }
    } catch {
      // response wasn't JSON
    }

    throw new ApiError(response.status, message, errorDetail);
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return response.json() as Promise<T>;
}

export const api = {
  storyToSpeech: {
    async generate(
      text: string,
      voice: string,
      speed: number,
    ): Promise<{ task_id: string; status: "queued" }> {
      return request("/api/story-to-speech/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, speed }),
      });
    },

    async getStatus(taskId: string): Promise<{
      task_id: string;
      status: "queued" | "generating" | "completed" | "failed";
      audio_url?: string;
      duration_seconds?: number;
      chunks_count?: number;
      voice?: string;
      speed?: number;
      error?: string;
    }> {
      return request(`/api/story-to-speech/jobs/${encodeURIComponent(taskId)}`, {
        cache: "no-store",
      });
    },

    async getAudioBlob(audioUrl: string): Promise<Blob> {
      const token = getToken();
      const headers = new Headers();
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const response = await fetch(`/api${audioUrl}`, { headers });
      if (response.status === 401) {
        removeToken();
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        if (typeof window !== "undefined") window.location.href = "/login";
        throw new ApiError(401, "Session expired. Please log in again.", "Unauthorized");
      }
      if (!response.ok) {
        let message = `Could not load generated audio (${response.status}).`;
        try {
          const error = await response.json();
          if (error.detail) message = error.detail;
        } catch { /* response was not JSON */ }
        throw new ApiError(response.status, message, message);
      }
      return response.blob();
    },
  },

  auth: {
    async register(data: UserCreate): Promise<User> {
      return request<User>("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        skipAuth: true,
      });
    },

    async login(username: string, password: string): Promise<Token> {
      const body = new URLSearchParams();
      body.append("username", username);
      body.append("password", password);

      return request<Token>("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        skipAuth: true,
      });
    },

    async me(): Promise<User> {
      return request<User>("/api/auth/me");
    },
  },

  channels: {
    async list(): Promise<Channel[]> {
      return request<Channel[]>("/api/channels");
    },

    async get(id: string): Promise<Channel> {
      return request<Channel>(`/api/channels/${id}`);
    },

    async create(data: ChannelCreate): Promise<Channel> {
      return request<Channel>("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    },

    async update(id: string, data: ChannelUpdate): Promise<Channel> {
      return request<Channel>(`/api/channels/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    },

    async delete(id: string): Promise<void> {
      return request<void>(`/api/channels/${id}`, {
        method: "DELETE",
      });
    },
  },

  visualStyles: {
    async list(): Promise<VisualStylesListOut> {
      return request<VisualStylesListOut>("/api/visual-styles", {
        skipAuth: true,
      });
    },
  },

  videos: {
    async listByChannel(channelId: string, view: VideoListView = FIRST_PAGE): Promise<VideoListOut> {
      return request<VideoListOut>(`/api/channels/${channelId}/videos${videoListQuery(view)}`);
    },

    async create(channelId: string, data: VideoCreate): Promise<VideoSummary> {
      return request<VideoSummary>(`/api/channels/${channelId}/videos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    },

    async updateVisualStyle(id: string, visualStyleId: VisualStyleId): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/visual-style`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visual_style_id: visualStyleId }),
      });
    },

    async get(id: string): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}`);
    },

    async editBeatImage(videoId: string, beatId: string, feedback: string, expectedImageRevision?: string, disableRetries = false): Promise<JobOut> {
      return request<JobOut>(`/api/videos/${videoId}/images/beats/${encodeURIComponent(beatId)}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback, expected_image_revision: expectedImageRevision, disable_retries: disableRetries }),
      });
    },

    async restoreBeatImage(videoId: string, beatId: string, revisionId: string, expectedImageRevision?: string): Promise<{ status: string }> {
      return request<{ status: string }>(`/api/videos/${videoId}/images/beats/${encodeURIComponent(beatId)}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision_id: revisionId, expected_image_revision: expectedImageRevision }),
      });
    },

    async delete(id: string): Promise<void> {
      return request<void>(`/api/videos/${id}`, {
        method: "DELETE",
      });
    },

    async getPublishDetails(id: string): Promise<PublishDetailsOut> {
      return request<PublishDetailsOut>(`/api/videos/${id}/publish-details`);
    },

    /** With a prompt the saved text is changed as asked. Without one everything is written fresh. */
    async createPublishDetails(id: string, prompt = ""): Promise<PublishDetailsOut> {
      return request<PublishDetailsOut>(`/api/videos/${id}/publish-details`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim() || null }),
      });
    },

    async start(id: string): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/start`, {
        method: "POST",
      });
    },

    async next(id: string): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/next`, {
        method: "POST",
      });
    },

    async runAll(id: string): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/run-all`, {
        method: "POST",
      });
    },

    async approveStep(id: string, stepName: string, autoAdvance: boolean = false): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/steps/${stepName}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auto_advance: autoAdvance }),
      });
    },

    async updateStepContent(
      id: string,
      stepName: string,
      output: Record<string, unknown>,
      changeSummary?: string
    ): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/steps/${stepName}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ output, change_summary: changeSummary || null }),
      });
    },

    async getStepHistory(id: string, stepName: string): Promise<StepRevision[]> {
      return request<StepRevision[]>(`/api/videos/${id}/steps/${stepName}/history`);
    },

    async rollbackStep(id: string, stepName: string, version: number): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/steps/${stepName}/rollback/${version}`, {
        method: "POST",
      });
    },

    async listJobs(id: string): Promise<JobOut[]> {
      return request<JobOut[]>(`/api/videos/${id}/jobs`, {
        cache: "no-store",
      });
    },

    async regenerateAudio(id: string, body: AudioRegenerateRequest): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/audio/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    },

    async regenerateAudioPlan(
      id: string,
      body: AudioPlanRegenerateRequest = {}
    ): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/audio/plan/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: body.prompt ?? null,
          force_refresh: Boolean(body.force_refresh),
          change_summary: body.change_summary ?? null,
        }),
      });
    },

    async rerunStep(
      id: string,
      stepName: string,
      prompt?: string,
      subtitleStyle?: string | null
    ): Promise<VideoDetail> {
      return request<VideoDetail>(`/api/videos/${id}/steps/${stepName}/rerun`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt || null,
          subtitle_style: subtitleStyle || null,
        }),
      });
    },

    async downloadBlob(id: string, captioned: boolean = true): Promise<{ blob: Blob; filename: string }> {
      const token = getToken();
      const headers = new Headers();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`/api/videos/${id}/download?captioned=${captioned}`, {
        method: "GET",
        headers,
        cache: "no-store",
      });

      if (!response.ok) {
        let msg = `Download failed (${response.status})`;
        try {
          const err = await response.json();
          if (err.detail) msg = err.detail;
        } catch {
          // ignore non-json
        }
        throw new ApiError(response.status, msg, msg);
      }

      // Try reading filename from Content-Disposition header if available
      const disposition = response.headers.get("content-disposition");
      let filename = `video-${id}.mp4`;
      if (disposition && disposition.includes("filename=")) {
        const match = disposition.match(/filename="?([^";]+)"?/);
        if (match?.[1]) {
          filename = match[1];
        }
      }

      const blob = await response.blob();
      return { blob, filename };
    },

    async getBeatImageBlob(videoId: string, beatId: string, signal?: AbortSignal): Promise<Blob> {
      const token = getToken();
      const headers = new Headers();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`/api/videos/${videoId}/images/beats/${encodeURIComponent(beatId.trim())}`, {
        method: "GET",
        headers,
        signal,
      });

      if (response.status === 401) {
        removeToken();
        if (typeof window !== "undefined") {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = "/login";
        }
        throw new ApiError(401, "Session expired. Please log in again.", "Unauthorized");
      }

      if (!response.ok) {
        let msg = `Failed to load beat ${beatId} image (${response.status})`;
        try {
          const err = await response.json();
          if (err.detail) msg = err.detail;
        } catch {
          // ignore non-json
        }
        throw new ApiError(response.status, msg, msg);
      }

      return response.blob();
    },

    async getSceneImageBlob(videoId: string, sceneIndex: number, signal?: AbortSignal): Promise<Blob> {
      const token = getToken();
      const headers = new Headers();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`/api/videos/${videoId}/images/${sceneIndex}`, {
        method: "GET",
        headers,
        signal,
      });

      if (response.status === 401) {
        removeToken();
        if (typeof window !== "undefined") {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = "/login";
        }
        throw new ApiError(401, "Session expired. Please log in again.", "Unauthorized");
      }

      if (!response.ok) {
        let msg = `Failed to load scene ${sceneIndex} image (${response.status})`;
        try {
          const err = await response.json();
          if (err.detail) msg = err.detail;
        } catch {
          // ignore non-json
        }
        throw new ApiError(response.status, msg, msg);
      }

      return response.blob();
    },

    async getNarrationAudioBlob(videoId: string): Promise<Blob> {
      const token = getToken();
      const headers = new Headers();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`/api/videos/${videoId}/audio`, {
        method: "GET",
        headers,
        cache: "no-store",
      });

      if (response.status === 401) {
        removeToken();
        if (typeof window !== "undefined") {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = "/login";
        }
        throw new ApiError(401, "Session expired. Please log in again.", "Unauthorized");
      }

      if (!response.ok) {
        let msg = `Failed to load narration audio (${response.status})`;
        try {
          const err = await response.json();
          if (err.detail) msg = err.detail;
        } catch {
          // ignore non-json
        }
        throw new ApiError(response.status, msg, msg);
      }

      return response.blob();
    },

    async getVideoBlob(videoId: string, captioned: boolean = true): Promise<Blob> {
      const { blob } = await this.downloadBlob(videoId, captioned);
      return blob;
    },

    async getSubtitles(videoId: string): Promise<SubtitleData> {
      return request<SubtitleData>(`/api/videos/${videoId}/subtitles`, {
        cache: "no-store",
      });
    },

    async getSubtitleStyles(): Promise<SubtitleStyleOut[]> {
      return request<SubtitleStyleOut[]>("/api/videos/subtitle-styles");
    },
  },

  audioLibrary: {
    async listAssets(params: AudioLibraryListParams = {}): Promise<AudioLibraryListOut> {
      const sp = new URLSearchParams();
      if (params.q !== undefined && params.q.trim()) sp.set("q", params.q.trim());
      if (params.asset_type !== undefined) sp.set("asset_type", params.asset_type);
      if (params.eligible_only !== undefined) {
        sp.set("eligible_only", String(params.eligible_only));
      }
      if (params.mood !== undefined && params.mood.trim()) sp.set("mood", params.mood.trim());
      if (params.environment !== undefined && params.environment.trim()) {
        sp.set("environment", params.environment.trim());
      }
      if (params.tag !== undefined && params.tag.trim()) sp.set("tag", params.tag.trim());
      if (params.loop_suitable !== undefined) {
        sp.set("loop_suitable", String(params.loop_suitable));
      }
      if (params.ids && params.ids.length > 0) {
        const cleanIds = params.ids.map((id) => id.trim()).filter(Boolean);
        if (cleanIds.length > 0) {
          sp.set("ids", cleanIds.join(","));
        }
      }
      if (params.limit !== undefined) sp.set("limit", String(params.limit));
      if (params.offset !== undefined) sp.set("offset", String(params.offset));

      const qs = sp.toString();
      return request<AudioLibraryListOut>(
        `/api/audio-library/assets${qs ? `?${qs}` : ""}`,
        { cache: "no-store" }
      );
    },

    async getAsset(assetId: string): Promise<AudioLibraryAssetOut> {
      return request<AudioLibraryAssetOut>(
        `/api/audio-library/assets/${encodeURIComponent(assetId.trim())}`,
        { cache: "no-store" }
      );
    },

    async getPreviewBlob(assetId: string, signal?: AbortSignal): Promise<Blob> {
      const cleanId = assetId.trim();
      const token = getToken();
      const headers = new Headers();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(
        `/api/audio-library/assets/${encodeURIComponent(cleanId)}/preview`,
        {
          method: "GET",
          headers,
          signal,
        }
      );

      if (response.status === 401) {
        removeToken();
        if (typeof window !== "undefined") {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = "/login";
        }
        throw new ApiError(401, "Session expired. Please log in again.", "Unauthorized");
      }

      if (!response.ok) {
        let msg = `Failed to load audio preview for '${cleanId}' (${response.status})`;
        try {
          const err = await response.json();
          if (err.detail) msg = err.detail;
        } catch {
          // ignore non-json
        }
        throw new ApiError(response.status, msg, msg);
      }

      return response.blob();
    },
  },
};


