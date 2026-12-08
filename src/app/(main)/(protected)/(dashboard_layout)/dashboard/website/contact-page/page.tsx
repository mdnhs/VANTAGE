import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/dashboard/page-header';
import { PageTabs } from '@/components/layout/page-tabs';
import { GlobalEditor } from '@/features/globals/components/global-editor';
import { seoTab } from '@/features/seo/components/seo-tab';
import { permissionFor } from '@/lib/admin/route-permissions';
import { requirePermission } from '@/server/lib/auth/session';

export const metadata: Metadata = {
  title: 'Contact page',
  robots: { index: false, follow: false, nocache: true },
};

// Reads the session cookie (via requirePermission) per request — must not be prerendered.
export const instant = false;

export default async function ContactPageContentPage() {
  const actor = await requirePermission(permissionFor('/dashboard/website/contact-page'));
  const seo = seoTab(actor, 'contact');

  return (
    <div className='flex flex-col gap-6'>
      <PageHeader
        title='Contact page'
        description='Everything on the public Contact page: the banner, phone, email, address and opening hours, the enquiry form, the wording around them, and how the page appears in search results and when shared.'
      />
      <PageTabs
        tabs={[
          {
            value: 'content',
            label: 'Page text',
            content: <GlobalEditor title='Contact page' keys={['page.contact']} embedded />,
          },
          {
            value: 'details',
            label: 'Phone, address & hours',
            content: <GlobalEditor title='Contact & workshop' keys={['contact']} embedded />,
          },
          {
            value: 'form',
            label: 'Contact form',
            content: <GlobalEditor title='Contact form' keys={['contactForm']} embedded />,
          },
          {
            value: 'labels',
            label: 'Info cards & map text',
            content: (
              <GlobalEditor
                title='Contact page wording'
                keys={['microcopy']}
                onlyFields={['contactInfo', 'visitUs']}
                embedded
              />
            ),
          },
          ...seo,
        ]}
      />
    </div>
  );
}
