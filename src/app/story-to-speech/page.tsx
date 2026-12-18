"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { api, formatErrorMessage } from "@/lib/api";

const MAX_CHARACTERS = 20_000;
const DEFAULT_VOICE = "am_adam";
const DEFAULT_SPEED = 0.94;
const VOICE_GROUPS = [
  { label: "American English · Female", voices: ["af_alloy", "af_aoede", "af_bella", "af_heart", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky"] },
  { label: "American English · Male", voices: ["am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa"] },
  { label: "British English · Female", voices: ["bf_alice", "bf_emma", "bf_isabella", "bf_lily"] },
  { label: "British English · Male", voices: ["bm_daniel", "bm_fable", "bm_george", "bm_lewis"] },
];

export default function StoryToSpeechPage() {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState(DEFAULT_VOICE);
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [duration, setDuration] = useState<number | null>(null);
  const [generatedSettings, setGeneratedSettings] = useState<{ voice: string; speed: number } | null>(null);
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
    setGeneratedSettings(null);
    setElapsed(0);
    try {
      const task = await api.storyToSpeech.generate(text, voice, speed);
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
      setGeneratedSettings({ voice: result.voice ?? voice, speed: result.speed ?? speed });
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
            <p className="mt-1 text-sm text-slate-600">Turn a pasted story into narration with local Kokoro voices.</p>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-800">
              Voice
              <select
                value={voice}
                onChange={(event) => setVoice(event.target.value)}
                disabled={busy}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
              >
                {VOICE_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.voices.map((voiceId) => (
                      <option key={voiceId} value={voiceId}>{voiceId}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-800">
              Speed <span className="font-normal text-slate-500">{speed.toFixed(2)}×</span>
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.01"
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
                disabled={busy}
                className="mt-3 block w-full accent-indigo-600 disabled:opacity-50"
                aria-label="Voice speed"
              />
              <span className="mt-1 flex justify-between text-xs font-normal text-slate-500"><span>0.50× slower</span><span>2.00× faster</span></span>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={`text-xs ${trimmedLength > MAX_CHARACTERS ? "text-red-600" : "text-slate-500"}`}>
              {trimmedLength.toLocaleString()} / {MAX_CHARACTERS.toLocaleString()} characters · {voice} at {speed.toFixed(2)}×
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
            <div>
              <h2 className="text-base font-semibold text-slate-900">Narration ready</h2>
              {generatedSettings && <p className="mt-1 text-xs text-slate-500">Generated with {generatedSettings.voice} at {generatedSettings.speed.toFixed(2)}× speed.</p>}
            </div>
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
