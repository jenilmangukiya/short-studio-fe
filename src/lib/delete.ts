import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { api, ApiError } from "./api.ts";
import type { Channel, VideoListOut } from "./types.ts";

/** Deletes a video. */
export function deleteVideo(videoId: string): Promise<void> {
  return ignoreAlreadyGone(api.videos.delete(videoId));
}

/** Deletes a channel with all of its videos. */
export function deleteChannel(channelId: string): Promise<void> {
  return ignoreAlreadyGone(api.channels.delete(channelId));
}

/** "Not found" counts as success, because the thing to delete is already gone. */
async function ignoreAlreadyGone(request: Promise<void>): Promise<void> {
  try {
    await request;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return;
    throw err;
  }
}

/** Says what goes away with a channel. The count is unknown until the video list has loaded. */
export function describeChannelDeletion(videoCount: number | undefined): string {
  if (videoCount === 0) return "This channel has no videos.";
  if (videoCount === 1) return "Its 1 video will be deleted too, with all its files.";
  return `${videoCount ? `All ${videoCount} videos` : "All videos"} in it will be deleted too, with all their files.`;
}

/** Every query about one video has the video id as the second part of its key. */
export function isQueryAboutVideo(queryKey: QueryKey, videoId: string): boolean {
  return queryKey[0] !== "channel" && queryKey[1] === videoId;
}

/** Takes a deleted video out of every loaded page of its channel's list and drops everything cached about it. */
export async function forgetDeletedVideo(
  queryClient: QueryClient,
  videoId: string,
  channelId: string
): Promise<void> {
  const listKey = ["channel", channelId, "videos"];
  const aboutVideo = { predicate: (query: { queryKey: QueryKey }) => isQueryAboutVideo(query.queryKey, videoId) };

  // Stop requests in flight first, so an old answer cannot bring the video back.
  await Promise.all([queryClient.cancelQueries({ queryKey: listKey }), queryClient.cancelQueries(aboutVideo)]);
  queryClient.setQueriesData<VideoListOut>({ queryKey: listKey }, (list) => {
    if (!list?.items.some((video) => video.id === videoId)) return list;
    return { ...list, total: list.total - 1, items: list.items.filter((video) => video.id !== videoId) };
  });
  queryClient.removeQueries(aboutVideo);
  await queryClient.invalidateQueries({ queryKey: listKey });
}

/** Takes a deleted channel out of the channel list and drops everything cached about it and its videos. */
export async function forgetDeletedChannel(queryClient: QueryClient, channelId: string): Promise<void> {
  const videos = queryClient
    .getQueriesData<VideoListOut>({ queryKey: ["channel", channelId, "videos"] })
    .flatMap(([, list]) => list?.items ?? []);
  const aboutChannel = {
    predicate: ({ queryKey }: { queryKey: QueryKey }) =>
      (queryKey[0] === "channel" && queryKey[1] === channelId) ||
      videos.some((video) => isQueryAboutVideo(queryKey, video.id)),
  };

  await Promise.all([queryClient.cancelQueries({ queryKey: ["channels"] }), queryClient.cancelQueries(aboutChannel)]);
  queryClient.setQueryData<Channel[]>(["channels"], (channels) =>
    channels?.filter((channel) => channel.id !== channelId)
  );
  queryClient.removeQueries(aboutChannel);
  await queryClient.invalidateQueries({ queryKey: ["channels"] });
}
