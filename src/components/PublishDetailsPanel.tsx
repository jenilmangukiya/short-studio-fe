"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, formatErrorMessage } from "@/lib/api";
import {
  formatTags,
  getPublishDetailsPollInterval,
  getScoreTone,
  publishDetailsKey,
} from "@/lib/publish-details";

interface PublishDetailsProps {
  videoId: string;
  scriptVersion: string;
}

function usePublishDetails({ videoId, scriptVersion }: PublishDetailsProps) {
  return useQuery({
    queryKey: [...publishDetailsKey(videoId), scriptVersion],
    queryFn: () => api.videos.getPublishDetails(videoId),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => getPublishDetailsPollInterval(query.state.data),
  });
}

/** Small sidebar entry that opens the panel. Hidden until there is a script to write about. */
export function PublishDetailsNavItem({
  isOpen,
  onOpen,
  ...props
}: PublishDetailsProps & { isOpen: boolean; onOpen: () => void }) {
  const { data } = usePublishDetails(props);
  if (!data || (!data.can_create && !data.details)) return null;

  return (
    <div className="mt-2 border-t border-slate-100 pt-2">
      <button
        type="button"
        onClick={onOpen}
        aria-pressed={isOpen}
        data-testid="publish-details-nav"
        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          isOpen ? "bg-indigo-50 font-semibold text-indigo-900" : "font-medium text-slate-700 hover:bg-slate-50"
        }`}
      >
        <span aria-hidden="true" className="w-5 shrink-0 text-center">
          📝
        </span>
        <span className="min-w-0 flex-1 truncate">YouTube text</span>
        <span className="shrink-0 text-xs font-medium text-slate-400">
          {data.status === "working" ? "Writing..." : data.details ? "Ready" : "Optional"}
        </span>
      </button>
    </div>
  );
}

/** Optional YouTube title, description and tags. Nothing is made until the user asks. */
export function PublishDetailsPanel({ videoId, scriptVersion }: PublishDetailsProps) {
  const queryClient = useQueryClient();
  const { data } = usePublishDetails({ videoId, scriptVersion });

  const createMutation = useMutation({
    mutationFn: (prompt: string) => api.videos.createPublishDetails(videoId, prompt),
    onSettled: () => queryClient.invalidateQueries({ queryKey: publishDetailsKey(videoId) }),
  });

  if (!data) return null;

  const { details } = data;
  const isWorking = data.status === "working" || createMutation.isPending;
  const error = createMutation.error ? formatErrorMessage(createMutation.error) : data.error;

  return (
    <section
      aria-labelledby="publish-details-title"
      data-testid="publish-details"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-2.5">
        <h2 id="publish-details-title" className="text-base font-bold text-slate-900">
          Title, description &amp; tags
        </h2>
        {details && data.can_create && (
          // A new result starts a new form. After a failure the form keeps what was typed.
          <CreateAgainForm
            key={details.created_at}
            isWorking={isWorking}
            onCreate={(prompt) => createMutation.mutate(prompt)}
          />
        )}
      </div>

      {error && !isWorking && (
        <p role="alert" className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {!details && (
        <div role="status" className="px-5 py-14 text-center">
          {isWorking ? (
            <>
              <span className="inline-block h-6 w-6 animate-spin rounded-full border-[3px] border-slate-200 border-t-indigo-600" />
              <p className="mt-2 text-sm font-semibold text-slate-900">Writing them now...</p>
              <p className="mt-1 text-sm text-slate-600">This can take a minute. You can keep working on your video.</p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-900">Get your text ready for YouTube</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
                AI reads your script and writes 3 titles, a description and tags. You can skip this.
              </p>
              <button
                type="button"
                onClick={() => createMutation.mutate("")}
                disabled={!data.can_create}
                className="mt-4 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                Create
              </button>
            </>
          )}
        </div>
      )}

      {details && (
        <div className={`space-y-5 p-5 ${isWorking ? "opacity-50" : ""}`}>
          {data.outdated && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              The script changed after these were written. Create them again to match it.
            </p>
          )}

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Pick a title</h3>
            <p className="text-xs text-slate-500">
              The % is the AI&apos;s guess of how well the title will work, not a promise.
            </p>
            <ul className="mt-2 space-y-2">
              {details.titles.map((title, index) => (
                <li
                  key={index}
                  className={`flex items-center gap-4 rounded-xl border p-3 ${
                    index === 0 ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200"
                  }`}
                >
                  <div className="w-14 shrink-0 text-center">
                    <span className="text-lg font-bold text-slate-900">{title.score}%</span>
                    <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${getScoreTone(title.score)}`}
                        style={{ width: `${title.score}%` }}
                      />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-slate-900">
                      {title.text}
                      {index === 0 && (
                        <span className="ml-2 text-xs font-semibold text-emerald-700">AI&apos;s top pick</span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{title.reason}</p>
                  </div>
                  <CopyButton text={title.text} label={`title ${index + 1}`} />
                </li>
              ))}
            </ul>
          </div>

          <CopyBlock heading="Description" text={details.description} />
          <CopyBlock heading="Tags" text={formatTags(details.tags)} />
        </div>
      )}
    </section>
  );
}

function CreateAgainForm({ isWorking, onCreate }: { isWorking: boolean; onCreate: (prompt: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [prompt, setPrompt] = useState("");

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        disabled={isWorking}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isWorking ? "Writing..." : "Create again"}
      </button>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onCreate(prompt);
      }}
      className="w-full pb-2"
    >
      <label htmlFor="publish-details-prompt" className="text-sm font-semibold text-slate-900">
        What should change? <span className="font-normal text-slate-500">(optional)</span>
      </label>
      <textarea
        id="publish-details-prompt"
        autoFocus
        rows={2}
        maxLength={1000}
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        disabled={isWorking}
        placeholder="For example: make the titles shorter and more mysterious"
        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isWorking}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isWorking ? "Writing..." : prompt.trim() ? "Change it" : "Create again"}
        </button>
        {!isWorking && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Cancel
          </button>
        )}
        <span className="text-xs text-slate-500">
          {prompt.trim()
            ? "AI changes only what you ask and keeps the rest."
            : "Leave it empty to write everything new."}
        </span>
      </div>
    </form>
  );
}

function CopyBlock({ heading, text }: { heading: string; text: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">{heading}</h3>
        <CopyButton text={text} label={heading.toLowerCase()} />
      </div>
      <p className="mt-2 whitespace-pre-line break-words rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800">
        {text}
      </p>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
    window.setTimeout(() => setResult(null), 2000);
  };

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={result ? undefined : `Copy ${label}`}
      className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
    >
      {result === "copied" ? "Copied ✓" : result === "failed" ? "Select and copy it" : "Copy"}
    </button>
  );
}
