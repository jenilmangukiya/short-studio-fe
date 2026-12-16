"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { api, formatErrorMessage } from "@/lib/api";

const MAX_CHARACTERS = 20_000;

export default function StoryToSpeechPage() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [duration, setDuration] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    if (downloadUrl && downloadUrl !== audioUrl) URL.revokeObjectURL(downloadUrl);
  }, [audioUrl, downloadUrl]);

  async function generate() {
    setError("");
    setBusy(true);
    setAudioUrl("");
    setDownloadUrl("");
    setDuration(null);
    setElapsed(0);
    try {
      const task = await api.storyToSpeech.generate(text);
      const startedAt = Date.now();
      let result;
      while (true) {
        result = await api.storyToSpeech.getStatus(task.task_id);
        setElapsed(Math.floor((Date.now() - startedAt) / 1000));
        if (result.status === "failed") throw new Error(result.error || "Narration generation failed.");
        if (result.status === "completed" && result.audio_url) break;
        if (Date.now() - startedAt > 30 * 60 * 1000) throw new Error("Narration is taking longer than expected. Please try again.");
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      const blob = await api.storyToSpeech.getAudioBlob(result.audio_url);
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      setDownloadUrl(url);
      setDuration(result.duration_seconds ?? null);
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const trimmedLength = text.trim().length;
  return (
    <AuthGuard>
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="text-xs text-slate-500 mb-1"><Link href="/channels" className="hover:text-indigo-600">Channels</Link> / Story to Speech</div>
            <h1 className="text-2xl font-bold text-slate-900">Story to Speech</h1>
            <p className="mt-1 text-sm text-slate-600">Turn a pasted story into narration with the local Kokoro am_adam voice.</p>
          </div>
          <Link href="/channels" className="text-xs font-medium text-slate-600 hover:text-indigo-700 px-3 py-1.5 rounded-lg border border-slate-200">Back</Link>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
          <label htmlFor="story-text" className="block text-sm font-semibold text-slate-800">Your story</label>
          <textarea
            id="story-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_CHARACTERS}
            placeholder="Paste your story here..."
            rows={14}
            disabled={busy}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={`text-xs ${trimmedLength > MAX_CHARACTERS ? "text-red-600" : "text-slate-500"}`}>
              {trimmedLength.toLocaleString()} / {MAX_CHARACTERS.toLocaleString()} characters · voice speed 0.94
            </p>
            <button
              type="button"
              onClick={generate}
              disabled={busy || trimmedLength === 0 || trimmedLength > MAX_CHARACTERS}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Generating narration…" : "Generate narration"}
            </button>
          </div>
          {busy && <p role="status" className="text-sm text-indigo-700">Synthesizing your story with Kokoro ({elapsed}s elapsed). Longer stories may take a few minutes.</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </section>

        {audioUrl && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Narration ready</h2>
            <audio className="w-full" controls src={audioUrl}>Audio playback is not supported by your browser.</audio>
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500">{duration ? `${Math.round(duration)} seconds` : "WAV audio"}</span>
              <a href={downloadUrl} download="story-narration.wav" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Download audio</a>
            </div>
          </section>
        )}
      </main>
    </AuthGuard>
  );
}
