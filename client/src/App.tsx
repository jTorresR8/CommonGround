import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import Profile from './pages/Profile';
import Register from './pages/Register';
import MemberDashboard from './pages/MemberDashboard';
import AdminDashboard from './pages/AdminDashboard';
import './App.css';

export interface User{
  email: string;
  role: string;
}

type ThemeMode = 'light' | 'dark' | 'system';

const THEME_KEY = 'common-ground-theme';

const getSystemTheme = (): 'light' | 'dark' =>
  window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') {
      return 'system';
    }

    const savedTheme = window.localStorage.getItem(THEME_KEY);
    return savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system'
      ? savedTheme
      : 'system';
  });

  useEffect(() => {
    const root = document.documentElement;
    const resolvedTheme = theme === 'system' ? getSystemTheme() : theme;

    root.dataset.theme = resolvedTheme;
    root.style.colorScheme = resolvedTheme;
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (theme !== 'system') {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleThemeChange = () => {
      const root = document.documentElement;
      root.dataset.theme = getSystemTheme();
      root.style.colorScheme = getSystemTheme();
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleThemeChange);
      return () => mediaQuery.removeEventListener('change', handleThemeChange);
    }

    mediaQuery.addListener(handleThemeChange);
    return () => mediaQuery.removeListener(handleThemeChange);
  }, [theme]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>CommonGround</h1>

        <div className="theme-toggle" aria-label="Theme selector">
          {(['light', 'dark', 'system'] as ThemeMode[]).map((option) => (
            <button
              key={option}
              type="button"
              className={`theme-button ${theme === option ? 'active' : ''}`}
              onClick={() => setTheme(option)}
              aria-pressed={theme === option}
            >
              {option[0].toUpperCase() + option.slice(1)}
            </button>
          ))}
        </div>
      </header>

      <nav className="app-nav" aria-label="Main navigation">
        <NavLink to="/">Home</NavLink>
        <NavLink to="/profile">Profile</NavLink>
        {!user ? (
          <NavLink to="/login">Login</NavLink>
        ) : (
          <NavLink to={user.role === 'admin' ? "/admin" : "/dashboard"}>Dashboard</NavLink>
        )}
      </nav>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login setUser={setUser} />} />

        <Route 
          path="/admin" 
          element={user?.role === 'admin' ? <AdminDashboard user={user} /> : <Navigate to="/login" />} 
        />

        <Route 
          path="/dashboard" 
          element={user?.role === 'member' ? <MemberDashboard user={user} /> : <Navigate to="/login" />} 
        />
      </Routes>
    </div>
  );
}

export default App;