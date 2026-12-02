import { z } from 'zod';

export const MAX_GALLERY_ADD = 100;

export const addGalleryItemsSchema = z.object({
  mediaIds: z.array(z.string().uuid()).min(1).max(MAX_GALLERY_ADD),
});

export const reorderGallerySchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(1000),
});
