'use client';

import { ArrowLeftIcon, ArrowRightIcon, ImagePlusIcon, VideoIcon, XIcon } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';

import { PageHeader } from '@/components/admin/dashboard/page-header';
import { Button } from '@/components/ui/button';
import { useActor, useCan } from '@/contexts/actor-provider';
import { MediaPickerDialog } from '@/features/media/components/media-picker-dialog';
import { UploadDropzone } from '@/features/media/components/upload-dropzone';
import type { MediaKind } from '@/features/media/types';

import { useAddToGallery, useGallery, useRemoveFromGallery, useReorderGallery } from '../hooks/use-gallery';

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
  const items = gallery.data ?? [];
  const inGallery = items.map((item) => item.file.id!);

  const move = (index: number, by: -1 | 1) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item!);
    order.reorder(next);
  };

  return (
    <div className='flex flex-col gap-6'>
      <PageHeader
        title='Gallery'
        description='Photos and videos shown on the public Gallery page. New files appear first.'
      />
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
      <ul className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'>
        {items.map(({ id, file }, index) => (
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
                {canUpdate ? (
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
