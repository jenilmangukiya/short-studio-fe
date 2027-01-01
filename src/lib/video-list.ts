import type { VideoSortOption } from "./video-ui.ts";

const STATUSES = ["draft", "in_progress", "completed", "failed"];
const SORTS: VideoSortOption[] = ["newest", "oldest", "title"];

/** What the channel page shows, kept in its address so that Back returns to the same page. */
export interface VideoListView {
  page: number;
  search: string;
  status: string;
  sort: VideoSortOption;
}

export const FIRST_PAGE: VideoListView = { page: 1, search: "", status: "all", sort: "newest" };

/** Reads the view from the address. Unknown values fall back to the normal view. */
export function readVideoListView(params: Pick<URLSearchParams, "get">): VideoListView {
  const page = Number(params.get("page"));
  const status = params.get("status") ?? "";
  return {
    page: Number.isInteger(page) && page >= 1 && page <= 1_000_000 ? page : FIRST_PAGE.page,
    search: (params.get("q") ?? "").trim().slice(0, 300),
    status: STATUSES.includes(status) ? status : FIRST_PAGE.status,
    sort: SORTS.find((sort) => sort === params.get("sort")) ?? FIRST_PAGE.sort,
  };
}

/** Writes only what differs from the normal view, for both the address and the API. */
export function videoListQuery({ page, search, status, sort }: VideoListView): string {
  const params = new URLSearchParams();
  if (page !== FIRST_PAGE.page) params.set("page", String(page));
  if (search) params.set("q", search);
  if (status !== FIRST_PAGE.status) params.set("status", status);
  if (sort !== FIRST_PAGE.sort) params.set("sort", sort);
  return params.size > 0 ? `?${params}` : "";
}

/** A new search, filter or order starts again at page 1. */
export function changeVideoListView(view: VideoListView, change: Partial<VideoListView>): VideoListView {
  return { ...view, page: FIRST_PAGE.page, ...change };
}
