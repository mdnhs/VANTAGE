'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { galleryApi, type GalleryItem } from '../services/api';

export const galleryKeys = { all: ['gallery'] as const };

export const useGallery = () => useQuery({ queryKey: galleryKeys.all, queryFn: galleryApi.list });

function useGalleryMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onError: (error) => toast.error(error.message),
    onSettled: () => client.invalidateQueries({ queryKey: galleryKeys.all }),
  });
}

export const useAddToGallery = () => useGalleryMutation(galleryApi.add);
export const useRemoveFromGallery = () => useGalleryMutation(galleryApi.remove);

// The new order shows at once; the refetch afterwards restores it if the save failed.
export function useReorderGallery() {
  const client = useQueryClient();
  const mutation = useGalleryMutation((items: GalleryItem[]) => galleryApi.reorder(items.map((item) => item.id)));
  return {
    ...mutation,
    reorder(items: GalleryItem[]) {
      client.setQueryData(galleryKeys.all, items);
      mutation.mutate(items);
    },
  };
}
