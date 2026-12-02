import { and, asc, desc, eq, inArray, isNull, like, min, or, sql } from 'drizzle-orm';
import { db, type DbLike } from '@/server/db';
import { galleryItems, media } from '@/server/db/schema';
import { toPublicImage } from '@/server/lib/media/resolve';

const VISUAL = or(like(media.mimeType, 'image/%'), like(media.mimeType, 'video/%'));

export const galleryRepository = {
  // Every item with a live file, in display order.
  async list() {
    const rows = await db
      .select({ id: galleryItems.id, media })
      .from(galleryItems)
      .innerJoin(media, eq(media.id, galleryItems.mediaId))
      .where(and(isNull(media.deletedAt), VISUAL))
      .orderBy(asc(galleryItems.displayOrder), desc(galleryItems.createdAt));
    return rows.map((row) => ({ id: row.id, file: toPublicImage(row.media)! }));
  },

  // The ids among these that are not a photo or a video.
  async notVisual(mediaIds: string[], dbLike: DbLike = db) {
    const rows = await dbLike
      .select({ id: media.id })
      .from(media)
      .where(and(inArray(media.id, mediaIds), sql`not (${VISUAL})`));
    return rows.map((row) => row.id);
  },

  // New files go to the top, keeping the order given. A file already in the gallery is skipped.
  async add(mediaIds: string[], dbLike: DbLike = db) {
    const [{ first }] = await dbLike.select({ first: min(galleryItems.displayOrder) }).from(galleryItems);
    const start = (first ?? 0) - mediaIds.length;
    const rows = await dbLike
      .insert(galleryItems)
      .values(mediaIds.map((mediaId, index) => ({ mediaId, displayOrder: start + index })))
      .onConflictDoNothing()
      .returning({ id: galleryItems.id });
    return rows.length;
  },

  async remove(id: string) {
    const rows = await db.delete(galleryItems).where(eq(galleryItems.id, id)).returning({ id: galleryItems.id });
    return rows.length > 0;
  },

  async reorder(ids: string[]) {
    const cases = sql.join(
      ids.map((id, index) => sql`WHEN ${id} THEN ${index}`),
      sql` `,
    );
    await db
      .update(galleryItems)
      .set({ displayOrder: sql`(CASE ${galleryItems.id} ${cases} END)::integer` })
      .where(inArray(galleryItems.id, ids));
  },
};
