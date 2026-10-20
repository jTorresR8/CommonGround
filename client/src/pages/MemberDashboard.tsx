import { useState } from 'react';
import { type User } from '../App';
import {searchCourses, searchMovies, searchInterests, searchBooks, searchMusic,} from '../api/searchService'; 
import SearchBar from '../components/SearchBar';
import ResultCard from '../components/ResultCard';
import MatchCard from '../components/MatchCard';

interface DashboardProps {
  user: User;
}

interface SearchResult {
  id?: string;
  externalId?: string;
  title?: string;
  name?: string;
  courseCode?: string;
  kind?: string;
  releaseDate?: string;
  overview?: string;
  artistType?: string | null;
  country?: string | null;
  disambiguation?: string;
  source?: string;
  authors?: string[];
  firstPublishYear?: number | null;
  imageUrl?: string | null;
}

export default function MemberDashboard({ user }: DashboardProps) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState('');
  const [searchType, setSearchType] = useState('movies');
  
  const [savedSelections, setSavedSelections] = useState<SearchResult[]>([]);
  const [minScore, setMinScore] = useState(50);

  // Hardcoded mock matches 
  const mockMatches = [
    { id: 'm1', name: 'Alex', score: 95, sharedInterests: ['Hereditary', 'Horror Movies'] },
    { id: 'm2', name: 'Sam', score: 70, sharedInterests: ['CEN 3031', 'Rock Climbing'] },
    { id: 'm3', name: 'Jordan', score: 45, sharedInterests: ['Legally Blonde'] }
  ];

  const handleSearch = async (query: string) => {
    try {
      setError('');
      let data;
      if (searchType === 'courses') data = await searchCourses(query);
      else if (searchType === 'movies') data = await searchMovies(query);
      else if (searchType === 'books') data = await searchBooks(query);
      else if (searchType === 'music') data = await searchMusic(query);
      else data = await searchInterests(query);
      setResults(data.results || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch results');
      setResults([]);
    }
  };

  const handleAddToProfile = (item: SearchResult) => {
    const uniqueId = item.id || item.externalId;
    if (!savedSelections.find(s => (s.id || s.externalId) === uniqueId)) {
      setSavedSelections([...savedSelections, item]);
    }
  };

  return (
    <div style={{ padding: '20px', display: 'flex', gap: '40px', flexWrap: 'wrap' }}>
      
      <div style={{ flex: '1 1 400px', maxWidth: '600px' }}>
        <h2>Member Dashboard</h2>
        <p>Welcome, {user.email || 'Member'}!</p>
        
        <div style={{ marginBottom: '10px' }}>
          <select 
            value={searchType} 
            onChange={(e) => { setSearchType(e.target.value); setResults([]); setError(''); }}
            style={{ padding: '8px', borderRadius: '4px', width: '100%' }}
          >
            <option value="movies">Movies</option>
            <option value="courses">Courses</option>
            <option value="books">Books</option>
            <option value="music">Music Artists</option>
            <option value="interests">General Interests</option>
          </select>
        </div>
        
        <SearchBar onSearch={handleSearch} placeholder={`Search for ${searchType}...`} />
        {error && <p style={{ color: 'red' }}>{error}</p>}
        
        <div style={{ marginTop: '20px' }}>
          {results.map((item, index) => {
            const uniqueId = item.id || item.externalId || `fallback-${index}`;
            const subtitle = item.source === 'openlibrary' ? [
              item.authors?.join(', ') || 'Author unavailable',
              item.firstPublishYear
                ? `First published ${item.firstPublishYear}`
                : 'Year unavailable',
            ].join(' · ')
          : item.source === 'tmdb' ? `Released ${item.releaseDate?.slice(0, 4) || 'Year unavailable'}`
          : item.courseCode ||
            item.kind ||
            [item.artistType, item.country].filter(Boolean).join(' · ');
            return (
              <ResultCard 
                key={uniqueId} 
                id={uniqueId} 
                title={item.title || item.name || 'Unknown'} 
                subtitle={subtitle}
                imageUrl={item.imageUrl}
                description={item.overview || item.disambiguation}
                onAdd={() => handleAddToProfile(item)} 
              />
            );
          })}
        </div>
      </div>

      <div style={{ flex: '1 1 400px', maxWidth: '500px', backgroundColor: '#f4f4f4', padding: '20px', borderRadius: '8px' }}>
        <h3>My Saved Interests ({savedSelections.length})</h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '30px' }}>
          {savedSelections.map((item, i) => (
            <span key={i} style={{ backgroundColor: '#fff', border: '1px solid #ccc', padding: '4px 8px', borderRadius: '16px', fontSize: '0.85em' }}>
              {item.title || item.name}
            </span>
          ))}
          {savedSelections.length === 0 && <span style={{ color: '#777' }}>Search and add items to see them here!</span>}
        </div>

        <h3>Discover Matches</h3>
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
            Minimum Compatibility Score: {minScore}%
          </label>
          <input 
            type="range" 
            min="0" max="100" 
            value={minScore} 
            onChange={(e) => setMinScore(Number(e.target.value))} 
            style={{ width: '100%' }}
          />
        </div>

        <div>
          {/*mock matches based on the slider value */}
          {mockMatches.filter(m => m.score >= minScore).map(match => (
            <MatchCard key={match.id} name={match.name} score={match.score} sharedInterests={match.sharedInterests} />
          ))}
          {mockMatches.filter(m => m.score >= minScore).length === 0 && (
            <p>No matches found above {minScore}%.</p>
          )}
        </div>
      </div>
      
    </div>
  );
}