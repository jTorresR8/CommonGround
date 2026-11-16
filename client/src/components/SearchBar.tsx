import { useState } from 'react';

interface SearchBarProps {
  onSearch: (query: string) => void;
  placeholder?: string;
}

export default function SearchBar({ onSearch, placeholder = 'Search...' }: SearchBarProps) {
  const [query, setQuery] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onSearch(query.trim());
    }
  };

  return (
    <form className="profile-search-form" onSubmit={handleSubmit}>
      <input
        type="text" 
        value={query} 
        onChange={(e) => setQuery(e.target.value)} 
        placeholder={placeholder}
        maxLength={200}
      />
      <button type="submit">
        Search
      </button>
    </form>
  );
}