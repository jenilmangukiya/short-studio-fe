"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { api } from "@/lib/api";
import { deleteChannel, describeChannelDeletion, forgetDeletedChannel } from "@/lib/delete";
import type { Channel } from "@/lib/types";

interface DeleteChannelDialogProps {
  channel: Pick<Channel, "id" | "name">;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteChannelDialog({ channel, onClose, onDeleted }: DeleteChannelDialogProps) {
  const queryClient = useQueryClient();
  const { data: videos } = useQuery({
    queryKey: ["channel", channel.id, "videos"],
    queryFn: () => api.videos.listByChannel(channel.id),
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
      text={describeChannelDeletion(videos?.length)}
      confirmLabel="Delete channel"
      isDeleting={deleteMutation.isPending}
      error={deleteMutation.error}
      onConfirm={() => deleteMutation.mutate()}
      onClose={onClose}
    />
  );
}
