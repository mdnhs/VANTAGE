import { index, integer, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { media } from './media';

// The public Gallery page: library photos and videos in the order the admin arranged them.
export const galleryItems = pgTable(
  'gallery_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mediaId: uuid('media_id')
      .notNull()
      .unique()
      .references(() => media.id, { onDelete: 'restrict' }),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('gallery_items_order_idx').on(table.displayOrder)],
);
