import type { Metadata } from 'next';

import { PageHeader } from '@/components/admin/dashboard/page-header';
import { PageTabs } from '@/components/layout/page-tabs';
import { GalleryManager } from '@/features/gallery/components/gallery-manager';
import { GlobalEditor } from '@/features/globals/components/global-editor';
import { seoTab } from '@/features/seo/components/seo-tab';
import { permissionFor } from '@/lib/admin/route-permissions';
import { requirePermission } from '@/server/lib/auth/session';

export const metadata: Metadata = {
  title: 'Gallery',
  robots: { index: false, follow: false, nocache: true },
};

export const instant = false;

export default async function GalleryAdminPage() {
  const actor = await requirePermission(permissionFor('/dashboard/website/gallery'));
  return (
    <div className='flex flex-col gap-6'>
      <PageHeader
        title='Gallery'
        description='The photos and videos on the public Gallery page, the text at the top of it, and how it looks when shared.'
      />
      <PageTabs
        tabs={[
          { value: 'items', label: 'Photos & videos', content: <GalleryManager /> },
          {
            value: 'text',
            label: 'Page text',
            content: <GlobalEditor title='Gallery page' keys={['page.gallery']} embedded />,
          },
          ...seoTab(actor, 'gallery'),
        ]}
      />
    </div>
  );
}
