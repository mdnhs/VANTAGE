import { readFileSync } from 'node:fs';
import path from 'node:path';

import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { db } from '@/server/db';
import { media, settings } from '@/server/db/schema';
import { galleryService } from '@/server/services/gallery-service';
import { mediaLibraryService } from '@/server/services/media-library-service';
import { call, createTestUser, sessionCookie } from '../support/session';

vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  cacheTag: vi.fn(),
  cacheLife: vi.fn(),
  revalidateTag: vi.fn(),
}));

let n = 0;
async function insertMedia(mimeType = 'image/png') {
  n += 1;
  const key = `vantage/media/2026/12/${String(n).padStart(16, '0')}-g`;
  const [row] = await db
    .insert(media)
    .values({ driver: 'local', key, url: `/uploads/${key}`, filename: `g${n}`, mimeType, sizeBytes: 1 })
    .returning();
  return row!;
}

const shown = async () => (await galleryService.listAdmin()).map((item) => item.file.id);

beforeEach(async () => {
  await db.execute(sql`truncate table media, gallery_items, settings cascade`);
});

describe('gallery', () => {
  it('adds photos and videos, newest on top, and skips a file already there', async () => {
    const [a, b, video] = [await insertMedia(), await insertMedia(), await insertMedia('video/mp4')];
    expect(await galleryService.add([a.id, b.id])).toEqual({ added: 2 });
    expect(await galleryService.add([video.id, a.id])).toEqual({ added: 1 });
    expect(await shown()).toEqual([video.id, a.id, b.id]);
  });

  it('refuses a PDF', async () => {
    const pdf = await insertMedia('application/pdf');
    await expect(galleryService.add([pdf.id])).rejects.toMatchObject({ status: 422 });
    expect(await shown()).toEqual([]);
  });

  it('reorders and removes, and keeps a shown file from being deleted', async () => {
    const [a, b] = [await insertMedia(), await insertMedia()];
    await galleryService.add([a.id, b.id]);
    const items = await galleryService.listAdmin();
    await galleryService.reorder([items[1]!.id, items[0]!.id]);
    expect(await shown()).toEqual([b.id, a.id]);
    const user = await createTestUser('owner');
    const owner = { userId: user.id, email: user.email, roles: ['owner'] } as never;
    await expect(mediaLibraryService.remove(owner, a.id)).rejects.toMatchObject({ status: 409 });
    await galleryService.remove(items[0]!.id);
    expect(await shown()).toEqual([b.id]);
  });

  it('lets an editor add over the API and refuses visitors and authors', async () => {
    const file = await insertMedia();
    const body = { mediaIds: [file.id] };
    expect((await call('/gallery', undefined, { method: 'POST', body })).status).toBe(401);
    const author = await sessionCookie('author');
    expect((await call('/gallery', author, { method: 'POST', body })).status).toBe(403);
    const editor = await sessionCookie('editor');
    expect((await call('/gallery', editor, { method: 'POST', body })).status).toBe(201);
    expect(await shown()).toEqual([file.id]);
  });
});

describe('gallery navigation migration', () => {
  const MIGRATION = readFileSync(
    path.join(import.meta.dirname, '../../src/server/db/migrations/0039_gallery_nav_link.sql'),
    'utf8',
  );
  const run = async () => {
    for (const statement of MIGRATION.split('--> statement-breakpoint')) await db.execute(sql.raw(statement));
  };
  const hrefs = async () => {
    const [row] = await db.select().from(settings).where(eq(settings.key, 'navigation'));
    return (row!.value as { links: { href: string }[] }).links.map((link) => link.href);
  };

  it('adds Gallery after Our Work in a saved navigation, once', async () => {
    await db.insert(settings).values({
      key: 'navigation',
      value: { links: [{ href: '/' }, { href: '/our-work' }, { href: '/contact' }] },
    });
    await run();
    await run();
    expect(await hrefs()).toEqual(['/', '/our-work', '/gallery', '/contact']);
  });

  it('leaves a full navigation alone', async () => {
    const links = Array.from({ length: 8 }, (_, i) => ({ href: `/p${i}` }));
    await db.insert(settings).values({ key: 'navigation', value: { links } });
    await run();
    expect(await hrefs()).toHaveLength(8);
  });
});
