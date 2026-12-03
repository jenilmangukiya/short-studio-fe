"use client";

import Link from "next/link";
import { AuthGuard } from "@/components/AuthGuard";
import { AudioLibraryBrowser } from "@/components/AudioLibraryBrowser";

export default function AudioLibraryPage() {
  return (
    <AuthGuard>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <Link href="/channels" className="hover:text-indigo-600 transition">
                Channels
              </Link>
              <span>/</span>
              <span className="text-slate-700 font-medium">Audio Library</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Audio Library
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              Inspect verified music, ambience, and sound-effect recordings available to the
              backend audio planner and mixer. Excluded recordings and license notes are shown
              for transparency; selection remains AI/backend-managed.
            </p>
          </div>
          <Link
            href="/channels"
            className="text-xs font-medium text-slate-600 hover:text-indigo-700 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-indigo-200 bg-white transition"
          >
            Back to Channels
          </Link>
        </div>

        <AudioLibraryBrowser />
      </div>
    </AuthGuard>
  );
}
