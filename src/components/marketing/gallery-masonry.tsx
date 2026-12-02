import Image from 'next/image';

import type { PublicImage } from '@/lib/media/public-image';

// A masonry wall in CSS columns: every photo and video keeps its own shape.
export function GalleryMasonry({ items }: { items: { id: string; file: PublicImage }[] }) {
  if (items.length === 0) {
    return <p className='text-center font-site-body text-[#a4abb6]'>New photos and videos are coming soon.</p>;
  }
  return (
    <ul className='columns-2 gap-3 sm:gap-4 lg:columns-3 xl:columns-4'>
      {items.map(({ id, file }, index) => (
        <li key={id} className='mb-3 break-inside-avoid overflow-hidden rounded-xl bg-[#252a33] sm:mb-4'>
          {file.mimeType?.startsWith('video/') ? (
            // #t=0.1 makes phones paint the first frame instead of an empty box.
            <video
              src={`${file.src}#t=0.1`}
              controls
              playsInline
              preload='metadata'
              aria-label={file.alt || `Gallery video ${index + 1}`}
              className='block h-auto w-full'
            />
          ) : (
            <a href={file.src} target='_blank' rel='noopener' aria-label={file.alt || `Open photo ${index + 1}`}>
              <Image
                src={file.src}
                alt={file.alt}
                width={file.width ?? 800}
                height={file.height ?? 600}
                sizes='(min-width: 1280px) 300px, (min-width: 1024px) 33vw, 50vw'
                {...(file.blurDataUrl ? { placeholder: 'blur' as const, blurDataURL: file.blurDataUrl } : {})}
                className='block h-auto w-full transition-transform duration-500 hover:scale-[1.03]'
              />
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
