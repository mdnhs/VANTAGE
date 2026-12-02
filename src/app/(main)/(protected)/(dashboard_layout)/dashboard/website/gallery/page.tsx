import type { Metadata } from 'next';
import { GalleryManager } from '@/features/gallery/components/gallery-manager';
import { permissionFor } from '@/lib/admin/route-permissions';
import { requirePermission } from '@/server/lib/auth/session';

export const metadata: Metadata = {
  title: 'Gallery',
  robots: { index: false, follow: false, nocache: true },
};

export const instant = false;

export default async function GalleryAdminPage() {
  await requirePermission(permissionFor('/dashboard/website/gallery'));
  return <GalleryManager />;
}
