import { GalleryMasonry } from '@/components/marketing/gallery-masonry';
import { PageAnimations } from '@/components/marketing/page-animations';
import { PageHero, SECTION_BG } from '@/components/marketing/ui/landing-primitives';
import { PageJsonLd } from '@/components/seo/page-json-ld';
import { getPageMetadata } from '@/server/queries/get-page-seo';
import { getSetting } from '@/server/queries/get-setting';
import { galleryService } from '@/server/services/gallery-service';

export async function generateMetadata() {
  return getPageMetadata('gallery');
}

export default async function GalleryPage() {
  const [items, copy] = await Promise.all([galleryService.listPublic(), getSetting('page.gallery')]);

  return (
    <main className='flex w-full flex-col'>
      <PageJsonLd id='gallery' />
      <PageHero
        page='gallery'
        eyebrow={copy.eyebrow}
        lines={[copy.line1, copy.accent].filter(Boolean)}
        subtext={copy.subtext}
      />
      <section className={`w-full ${SECTION_BG.raised} py-14 sm:py-24`}>
        <div className='mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-12 xl:px-0'>
          <GalleryMasonry items={items} />
        </div>
      </section>
      <PageAnimations />
    </main>
  );
}
