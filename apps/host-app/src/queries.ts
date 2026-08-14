import { useQuery } from '@tanstack/react-query';
import type { DataAppError } from '@exercise/message-contract';
import { getAlbumImages, searchAlbums } from './dataAppClient';

export function useSearchAlbums(query: string) {
  return useQuery<Awaited<ReturnType<typeof searchAlbums>>, DataAppError>({
    queryKey: ['albums', query],
    queryFn: () => searchAlbums(query),
    enabled: query.length > 0,
  });
}

export function useAlbumImages(albumId: string | null) {
  return useQuery<Awaited<ReturnType<typeof getAlbumImages>>, DataAppError>({
    queryKey: ['album-images', albumId],
    queryFn: () => getAlbumImages(albumId as string),
    enabled: albumId !== null,
  });
}
