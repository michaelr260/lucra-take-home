import type { DataAppError, ImgurImage } from '@exercise/message-contract';

interface ImageGalleryProps {
  albumId: string | null;
  isLoading: boolean;
  error: DataAppError | null;
  images: ImgurImage[] | undefined;
}

export function ImageGallery({ albumId, isLoading, error, images }: ImageGalleryProps) {
  if (!albumId) {
    return null;
  }
  if (isLoading) {
    return <p role="status">Loading images…</p>;
  }
  if (error) {
    return (
      <p role="alert">
        Couldn't load images: {error.message} ({error.code})
      </p>
    );
  }
  if (!images || images.length === 0) {
    return <p>This album has no images.</p>;
  }

  return (
    <ul>
      {images.map((image) => (
        <li key={image.id}>
          <img src={image.url} alt={image.title ?? image.description ?? ''} width={200} />
        </li>
      ))}
    </ul>
  );
}
