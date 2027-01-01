"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import type { VideoSummary } from "@/lib/types";
import { deleteVideo, forgetDeletedVideo } from "@/lib/delete";

interface DeleteVideoDialogProps {
  video: Pick<VideoSummary, "id" | "channel_id" | "topic">;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteVideoDialog({ video, onClose, onDeleted }: DeleteVideoDialogProps) {
  const queryClient = useQueryClient();
  const deleteMutation = useMutation({
    mutationFn: () => deleteVideo(video.id),
    onSuccess: () => {
      onDeleted();
      return forgetDeletedVideo(queryClient, video.id, video.channel_id);
    },
  });

  return (
    <ConfirmDeleteDialog
      title="Delete this video?"
      name={video.topic}
      text="The script, pictures, voice and finished video will all be deleted."
      confirmLabel="Delete video"
      isDeleting={deleteMutation.isPending}
      error={deleteMutation.error}
      onConfirm={() => deleteMutation.mutate()}
      onClose={onClose}
    />
  );
}
