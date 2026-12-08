'use client';

import { ArrowLeftIcon, ArrowRightIcon, ImagePlusIcon, SearchIcon, Share2Icon, VideoIcon, XIcon } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActor, useCan } from '@/contexts/actor-provider';
import { MediaPickerDialog } from '@/features/media/components/media-picker-dialog';
import { UploadDropzone } from '@/features/media/components/upload-dropzone';
import type { MediaKind } from '@/features/media/types';

import { useAddToGallery, useGallery, useRemoveFromGallery, useReorderGallery } from '../hooks/use-gallery';

// The native share sheet where the browser has one (phones), otherwise the link is copied.
async function shareLink(url: string, title: string) {
  const absolute = new URL(url, window.location.origin).toString();
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, url: absolute });
      return;
    }
    await navigator.clipboard.writeText(absolute);
    toast.success('Link copied');
  } catch (error) {
    // Closing the share sheet is not an error.
    if (error instanceof DOMException && error.name === 'AbortError') return;
    toast.error('Could not share. Copy the link from the address bar instead.');
  }
}

const fileName = (src: string) => decodeURIComponent(src.split('?')[0]?.split('/').pop() ?? '');

export function GalleryManager() {
  const actor = useActor();
  const editable = !actor.impersonatedBy;
  const canCreate = useCan({ content: ['create'] }) && editable;
  const canUpdate = useCan({ content: ['update'] }) && editable;
  const canDelete = useCan({ content: ['delete'] }) && editable;
  const canUpload = useCan({ media: ['upload'] }) && canCreate;
  const gallery = useGallery();
  const add = useAddToGallery();
  const remove = useRemoveFromGallery();
  const order = useReorderGallery();
  const [picking, setPicking] = useState<MediaKind | null>(null);
  const [query, setQuery] = useState('');
  const items = gallery.data ?? [];
  // Matches the description, the file name, or "photo" / "video".
  const needle = query.trim().toLowerCase();
  const searching = needle !== '';
  const visible = items
    .map((item, index) => ({ ...item, index }))
    .filter(({ file }) =>
      !searching
        ? true
        : [file.alt, fileName(file.src), file.mimeType?.startsWith('video/') ? 'video' : 'photo image']
            .join(' ')
            .toLowerCase()
            .includes(needle),
    );
  const inGallery = items.map((item) => item.file.id!);

  const move = (index: number, by: -1 | 1) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item!);
    order.reorder(next);
  };

  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='relative min-w-56 flex-1 sm:max-w-sm'>
          <SearchIcon
            aria-hidden
            className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground'
          />
          <Input
            type='search'
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder='Search by description, file name, photo or video'
            aria-label='Search the gallery'
            className='pl-9'
          />
        </div>
        <Button type='button' variant='outline' onClick={() => void shareLink('/gallery', 'Our gallery')}>
          <Share2Icon className='size-4' /> Share gallery page
        </Button>
      </div>
      {canUpload ? <UploadDropzone kind='visual' onUploaded={(item) => add.mutate([item.id])} /> : null}
      {canCreate ? (
        <div className='flex flex-wrap gap-2'>
          <Button type='button' variant='outline' onClick={() => setPicking('image')}>
            <ImagePlusIcon className='size-4' /> Add photos from library
          </Button>
          <Button type='button' variant='outline' onClick={() => setPicking('video')}>
            <VideoIcon className='size-4' /> Add videos from library
          </Button>
        </div>
      ) : null}
      {gallery.isError ? (
        <p role='alert' className='text-sm text-destructive'>
          {gallery.error.message}
        </p>
      ) : null}
      {gallery.isSuccess && items.length === 0 ? (
        <p className='text-sm text-muted-foreground'>The gallery is empty. Upload photos or videos to fill it.</p>
      ) : null}
      {searching && items.length > 0 ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {visible.length === 0
            ? 'Nothing matches your search.'
            : `${visible.length} of ${items.length} shown. Clear the search to reorder.`}
        </p>
      ) : null}
      <ul className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'>
        {visible.map(({ id, file, index }) => (
          <li key={id} className='flex flex-col gap-1 rounded-xl border bg-card p-2'>
            <span className='relative block aspect-square overflow-hidden rounded-lg bg-muted'>
              {file.mimeType?.startsWith('video/') ? (
                <video src={`${file.src}#t=0.1`} preload='metadata' muted controls className='size-full object-cover' />
              ) : (
                <Image
                  src={file.src}
                  alt={file.alt}
                  fill
                  sizes='(min-width: 1280px) 20vw, 50vw'
                  className='object-cover'
                />
              )}
            </span>
            <div className='flex items-center justify-between'>
              <div>
                {canUpdate && !searching ? (
                  <>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon'
                      className='size-7'
                      disabled={index === 0 || order.isPending}
                      aria-label={`Move item ${index + 1} earlier`}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowLeftIcon className='size-3.5' />
                    </Button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon'
                      className='size-7'
                      disabled={index === items.length - 1 || order.isPending}
                      aria-label={`Move item ${index + 1} later`}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowRightIcon className='size-3.5' />
                    </Button>
                  </>
                ) : null}
              </div>
              <div className='flex'>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='size-7'
                  aria-label={`Share item ${index + 1}`}
                  onClick={() => void shareLink(file.src, file.alt || 'Gallery item')}
                >
                  <Share2Icon className='size-3.5' />
                </Button>
                {canDelete ? (
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    className='size-7'
                    aria-label={`Remove item ${index + 1} from the gallery`}
                    onClick={() => remove.mutate(id)}
                  >
                    <XIcon className='size-3.5' />
                  </Button>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {picking ? (
        <MediaPickerDialog
          open
          onOpenChange={(open) => !open && setPicking(null)}
          kind={picking}
          multiple
          selectedIds={inGallery}
          onPick={(item) => {
            const existing = items.find((entry) => entry.file.id === item.id);
            if (!existing) add.mutate([item.id]);
            else if (canDelete) remove.mutate(existing.id);
          }}
        />
      ) : null}
    </div>
  );
}
