import type { DataAppError, Album } from '@exercise/message-contract';

interface AlbumListProps {
  query: string;
  isLoading: boolean;
  error: DataAppError | null;
  albums: Album[] | undefined;
  selectedAlbumId: string | null;
  onSelect: (albumId: string) => void;
}

export function AlbumList({ query, isLoading, error, albums, selectedAlbumId, onSelect }: AlbumListProps) {
  if (!query) {
    return <p>Search for an album to get started.</p>;
  }
  if (isLoading) {
    return <p role="status">Searching albums…</p>;
  }
  if (error) {
    return (
      <p role="alert">
        Couldn't search albums: {error.message} ({error.code})
      </p>
    );
  }
  if (!albums || albums.length === 0) {
    return <p>No albums found for "{query}".</p>;
  }

  return (
    <ul>
      {albums.map((album) => (
        <li key={album.id}>
          <button
            type="button"
            onClick={() => onSelect(album.id)}
            aria-pressed={album.id === selectedAlbumId}
          >
            {album.coverUrl && <img src={album.coverUrl} alt="" width={80} height={80} />}
            <span>{album.title}</span>
            <span>{album.imageCount} images</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
