import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '@/server/api/types';
import { assertContentWrite } from '@/server/lib/auth/content-access';
import { ApiError } from '@/server/lib/errors';
import { ok } from '@/server/lib/response';
import { zValidator } from '@/server/lib/validator';
import { auditRoute } from '@/server/middleware/audit-route';
import { actorOf, can } from '@/server/middleware/auth';
import { notViewingAs, VIEW_AS_READ_ONLY } from '@/server/middleware/view-as';
import { galleryService } from '@/server/services/gallery-service';
import { addGalleryItemsSchema, reorderGallerySchema } from '@/validations/gallery-schema';

const idParamSchema = z.object({ id: z.string().uuid() });

// Admin only: the public page reads the service directly.
export const gallery = new Hono<AppEnv>()
  .get('/', can({ content: ['read'] }), async (c) => ok(c, await galleryService.listAdmin()))

  .post(
    '/',
    can({ content: ['create'] }),
    notViewingAs(VIEW_AS_READ_ONLY),
    auditRoute({ action: 'gallery.add', entityType: 'gallery_item', summary: 'Files added to the gallery' }),
    zValidator('json', addGalleryItemsSchema),
    async (c) => {
      assertContentWrite(actorOf(c), { type: 'gallery-item', action: 'create' });
      return ok(c, await galleryService.add(c.req.valid('json').mediaIds), { status: 201 });
    },
  )

  .patch(
    '/reorder',
    can({ content: ['update'] }),
    notViewingAs(VIEW_AS_READ_ONLY),
    auditRoute({ action: 'gallery.reorder', entityType: 'gallery_item', summary: 'Gallery reordered' }),
    zValidator('json', reorderGallerySchema),
    async (c) => {
      assertContentWrite(actorOf(c), { type: 'gallery-item', action: 'reorder' });
      await galleryService.reorder(c.req.valid('json').ids);
      return ok(c, { success: true });
    },
  )

  .delete(
    '/:id',
    can({ content: ['delete'] }),
    notViewingAs(VIEW_AS_READ_ONLY),
    auditRoute({ action: 'gallery.remove', entityType: 'gallery_item', summary: 'File removed from the gallery' }),
    zValidator('param', idParamSchema),
    async (c) => {
      if (!(await galleryService.remove(c.req.valid('param').id))) throw ApiError.notFound('Gallery item not found');
      return ok(c, { success: true });
    },
  );
