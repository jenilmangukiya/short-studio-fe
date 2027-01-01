"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { api } from "@/lib/api";
import { deleteChannel, describeChannelDeletion, forgetDeletedChannel } from "@/lib/delete";
import type { Channel } from "@/lib/types";
import { FIRST_PAGE } from "@/lib/video-list";

interface DeleteChannelDialogProps {
  channel: Pick<Channel, "id" | "name">;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteChannelDialog({ channel, onClose, onDeleted }: DeleteChannelDialogProps) {
  const queryClient = useQueryClient();
  const { data: videoCount } = useQuery({
    queryKey: ["channel", channel.id, "videos", FIRST_PAGE],
    queryFn: () => api.videos.listByChannel(channel.id),
    select: (list) => list.total,
  });
  const deleteMutation = useMutation({
    mutationFn: () => deleteChannel(channel.id),
    onSuccess: () => {
      onDeleted();
      return forgetDeletedChannel(queryClient, channel.id);
    },
  });

  return (
    <ConfirmDeleteDialog
      title="Delete this channel?"
      name={channel.name}
      text={describeChannelDeletion(videoCount)}
      confirmLabel="Delete channel"
      isDeleting={deleteMutation.isPending}
      error={deleteMutation.error}
      onConfirm={() => deleteMutation.mutate()}
      onClose={onClose}
    />
  );
}
