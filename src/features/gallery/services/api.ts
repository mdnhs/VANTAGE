import { MediaApiError } from '@/features/media/services/api';
import { API_ROUTES } from '@/lib/routes/api-routes';
import type { PublicImage } from '@/lib/media/public-image';

export type GalleryItem = { id: string; file: PublicImage };

const BASE_URL = `${process.env.NEXT_PUBLIC_API_PREFIX || '/api'}${process.env.NEXT_PUBLIC_API_VERSION || '/v1'}`;

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    credentials: 'include',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new MediaApiError(
      json?.error?.message ?? 'Request failed',
      res.status,
      json?.error?.code,
      json?.error?.causes,
      json?.error?.details,
    );
  }
  return json.data as T;
}

export const galleryApi = {
  list: () => request<GalleryItem[]>(API_ROUTES.gallery.list),
  add: (mediaIds: string[]) => request<{ added: number }>(API_ROUTES.gallery.add, 'POST', { mediaIds }),
  reorder: (ids: string[]) => request<unknown>(API_ROUTES.gallery.reorder, 'PATCH', { ids }),
  remove: (id: string) => request<unknown>(API_ROUTES.gallery.remove(id), 'DELETE'),
};
