import { GalleryMasonry } from '@/components/marketing/gallery-masonry';
import { PageAnimations } from '@/components/marketing/page-animations';
import { PageHero, SECTION_BG } from '@/components/marketing/ui/landing-primitives';
import { PageJsonLd } from '@/components/seo/page-json-ld';
import { getPageMetadata } from '@/server/queries/get-page-seo';
import { galleryService } from '@/server/services/gallery-service';

export async function generateMetadata() {
  return getPageMetadata('gallery');
}

export default async function GalleryPage() {
  const items = await galleryService.listPublic();

  return (
    <main className='flex w-full flex-col'>
      <PageJsonLd id='gallery' />
      <PageHero
        page='gallery'
        eyebrow='Gallery'
        lines={['From Our', 'Workshop.']}
        subtext='Photos and videos of the cars, the craft and the people behind every repair.'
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
