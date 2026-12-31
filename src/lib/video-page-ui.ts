import { getPipelineStepLabel, type StepOut } from "./types.ts";

interface StepWords {
  /** While the step runs. */
  working: string;
  /** Button that starts the step. */
  make: string;
  /** Title when the user has to check the result. */
  check: string;
  /** Title when the step failed. */
  failed: string;
}

const STEP_WORDS: Record<string, StepWords> = {
  creative: {
    working: "Writing your story...",
    make: "Write the story",
    check: "Check your story",
    failed: "The story didn't work",
  },
  video_bible: {
    working: "Creating your characters and world...",
    make: "Create characters and world",
    check: "Check your characters and world",
    failed: "The characters and world didn't work",
  },
  storyboard: {
    working: "Planning your scenes...",
    make: "Plan the scenes",
    check: "Check your scenes",
    failed: "The scenes didn't work",
  },
  images: {
    working: "Making your images...",
    make: "Make the images",
    check: "Check your images",
    failed: "The images didn't work",
  },
  voiceover: {
    working: "Making the voice...",
    make: "Make the voice",
    check: "Check the voice",
    failed: "The voice didn't work",
  },
  render: {
    working: "Putting your video together...",
    make: "Make the video",
    check: "Check your video",
    failed: "Making the video didn't work",
  },
  subtitles: {
    working: "Adding subtitles...",
    make: "Add subtitles",
    check: "Check your subtitles",
    failed: "The subtitles didn't work",
  },
};

export function getStepWords(stepName: string): StepWords {
  const label = getPipelineStepLabel(stepName);
  return (
    STEP_WORDS[stepName.toLowerCase()] ?? {
      working: `Working on ${label}...`,
      make: `Make ${label}`,
      check: `Check ${label}`,
      failed: `${label} didn't work`,
    }
  );
}

const APPROVAL_QUESTIONS: Record<string, string> = {
  creative:
    "Your story is ready to review. Approve it to continue, or use Rerun Step to tell the AI what to change.",
  video_bible:
    "Do the people, places and mood look right? Approve to continue, or use Rerun Step to tell the AI what to change.",
  storyboard:
    "Read through the scenes. Do the words and pictures match your story? Approve to continue, or use Rerun Step to tell the AI what to change.",
  images:
    "Do the images look right? Approve to continue, or use Edit Image on any image you want to change.",
  voiceover:
    "Listen to the voice. Does it sound right? Approve to continue. To change the words, rerun the Creative step.",
  render: "Watch your video. Happy with it? Approve to continue.",
  subtitles:
    "Watch the video with subtitles. You can try a different style below. Approve when you are happy with it.",
};

export function getApprovalQuestion(stepName: string): string {
  return APPROVAL_QUESTIONS[stepName.toLowerCase()] ?? "Look at the result below. Approve it to continue.";
}

/** Short everyday words for a step's status. Empty when there is nothing to do yet. */
export function getStepStatusLabel(status: string): string {
  switch (status) {
    case "done":
      return "Done";
    case "awaiting_approval":
      return "Check this";
    case "running":
      return "Working";
    case "failed":
      return "Didn't work";
    case "stale":
      return "Make again";
    default:
      return "Not started";
  }
}

export type VideoPageKind =
  | "not_started"
  | "working"
  | "ready"
  | "sound_outdated"
  | "storyboard_broken"
  | "check"
  | "failed"
  | "outdated"
  | "next";

export interface VideoPageState {
  kind: VideoPageKind;
  title: string;
  text: string;
  /** Main button text. Null when there is nothing to press. */
  button: string | null;
  /** The step this state is about. */
  stepName: string | null;
}

/** Decide the one thing the user should do now on the video page. */
export function getVideoPageState({
  steps,
  isSoundPlanOutdated,
  isStoryboardBlocked,
}: {
  steps: readonly Pick<StepOut, "name" | "status" | "position">[];
  isSoundPlanOutdated: boolean;
  /** The storyboard has a problem that stops the current step. */
  isStoryboardBlocked: boolean;
}): VideoPageState {
  if (steps.length === 0) {
    return {
      kind: "not_started",
      title: "Ready to make your video?",
      text: "We start with the story. You can check each step before the next one begins.",
      button: "Create my video",
      stepName: null,
    };
  }

  const sorted = [...steps].sort((a, b) => a.position - b.position);
  const running = sorted.find((step) => step.status === "running");
  if (running) {
    return {
      kind: "working",
      title: getStepWords(running.name).working,
      text: "This can take a few minutes. You can leave this page and come back later.",
      button: null,
      stepName: running.name,
    };
  }

  if (isStoryboardBlocked && isSoundPlanOutdated) {
    return {
      kind: "sound_outdated",
      title: "The sound plan is out of date",
      text: "Open the Storyboard step and update its sound. Then you can continue.",
      button: "Open Storyboard",
      stepName: "storyboard",
    };
  }

  const current = sorted.find((step) => step.status !== "done");
  if (!current) {
    return {
      kind: "ready",
      title: "Your video is ready 🎉",
      text: "Watch it or download it.",
      button: null,
      stepName: null,
    };
  }

  if (isStoryboardBlocked) {
    return {
      kind: "storyboard_broken",
      title: "The storyboard has a problem",
      text: "Open the Storyboard step and use Rerun Step to make it again.",
      button: "Open Storyboard",
      stepName: "storyboard",
    };
  }

  const words = getStepWords(current.name);
  switch (current.status) {
    case "awaiting_approval": {
      const isLast = current === sorted[sorted.length - 1];
      return {
        kind: "check",
        title: words.check,
        text: getApprovalQuestion(current.name),
        button: isLast ? "Approve and finish" : "Approve & Next →",
        stepName: current.name,
      };
    }
    case "failed":
      return {
        kind: "failed",
        title: words.failed,
        text: "Something went wrong. Try again. If it keeps failing, open Technical details to see why.",
        button: "Try again",
        stepName: current.name,
      };
    case "stale":
      return {
        kind: "outdated",
        title: `${getPipelineStepLabel(current.name)} is out of date`,
        text: "Something changed in an earlier step, so this step needs to be made again.",
        button: `${words.make} again`,
        stepName: current.name,
      };
    default:
      return {
        kind: "next",
        title: `Next: ${getPipelineStepLabel(current.name)}`,
        text: "Everything before this step is done.",
        button: words.make,
        stepName: current.name,
      };
  }
}

/** One short line about the video length, from the best number we have. */
export function getVideoLengthLabel({
  actualSeconds,
  estimatedSeconds,
  requestedSeconds,
}: {
  actualSeconds: number | null;
  estimatedSeconds: number | null;
  requestedSeconds: number | null;
}): string {
  if (actualSeconds !== null) return `${Math.round(actualSeconds)} seconds`;
  const guess = estimatedSeconds ?? requestedSeconds;
  return guess !== null ? `About ${Math.round(guess)} seconds` : "Length depends on the story";
}
