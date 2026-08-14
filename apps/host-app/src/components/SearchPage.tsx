import { useState } from 'react';
import { SearchForm } from './SearchForm';
import { AlbumList } from './AlbumList';
import { ImageGallery } from './ImageGallery';
import { useAlbumImages, useSearchAlbums } from '../queries';

export function SearchPage() {
  const [query, setQuery] = useState('');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);

  const albumsQuery = useSearchAlbums(query);
  const imagesQuery = useAlbumImages(selectedAlbumId);

  const handleSearch = (nextQuery: string) => {
    setQuery(nextQuery);
    setSelectedAlbumId(null);
  };

  return (
    <main>
      <h1>Imgur Album Search</h1>
      <SearchForm onSearch={handleSearch} />
      <AlbumList
        query={query}
        isLoading={albumsQuery.isLoading}
        error={albumsQuery.error ?? null}
        albums={albumsQuery.data}
        selectedAlbumId={selectedAlbumId}
        onSelect={setSelectedAlbumId}
      />
      <ImageGallery
        albumId={selectedAlbumId}
        isLoading={imagesQuery.isLoading}
        error={imagesQuery.error ?? null}
        images={imagesQuery.data}
      />
    </main>
  );
}
