import { cacheLife, cacheTag, revalidateTag } from 'next/cache';
import { MEDIA_TAG } from '@/lib/cache/media-tag';
import { CACHE_TAGS } from '@/lib/cache/tags';
import { ApiError, ERROR_CODES } from '@/server/lib/errors';
import { writeWithMedia } from '@/server/lib/media/content-images';
import { assertMediaExists } from '@/server/lib/media/assert-media';
import { galleryRepository } from '@/server/repositories/gallery-repository';

const LIST_TAG = CACHE_TAGS.all('gallery');
const NOT_VISUAL = 'Only photos and videos can go in the gallery.';

async function listPublicCached() {
  'use cache';
  cacheTag(MEDIA_TAG);
  cacheTag(LIST_TAG);
  cacheLife('hours');
  return galleryRepository.list();
}

export const galleryService = {
  listPublic: listPublicCached,

  // Uncached: the admin screen always shows what is stored.
  listAdmin: () => galleryRepository.list(),

  async add(mediaIds: string[]) {
    const ids = [...new Set(mediaIds)];
    await assertMediaExists(ids);
    if ((await galleryRepository.notVisual(ids)).length > 0) {
      throw new ApiError(ERROR_CODES.VALIDATION_ERROR, NOT_VISUAL, 422, { mediaIds: [NOT_VISUAL] });
    }
    const added = await writeWithMedia(ids, (tx) => galleryRepository.add(ids, tx));
    revalidateTag(LIST_TAG, 'hours');
    return { added };
  },

  async remove(id: string) {
    const removed = await galleryRepository.remove(id);
    revalidateTag(LIST_TAG, 'hours');
    return removed;
  },

  async reorder(ids: string[]) {
    await galleryRepository.reorder(ids);
    revalidateTag(LIST_TAG, 'hours');
  },
};
