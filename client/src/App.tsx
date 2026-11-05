import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import Profile from './pages/Profile';
import Register from './pages/Register';
import MemberDashboard from './pages/MemberDashboard';
import AdminDashboard from './pages/AdminDashboard';
import { getCurrentUser, logout, type User } from './api/authService';
import './App.css';

export type { User } from './api/authService';

type ThemeMode = 'light' | 'dark' | 'system';

const THEME_KEY = 'common-ground-theme';

const getSystemTheme = (): 'light' | 'dark' =>
  window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      try {
        const currentUser = await getCurrentUser();
        if (!cancelled) setUser(currentUser);
      } catch (error) {
        if (!cancelled) {
          setSessionError(
            error instanceof Error ? error.message : 'Unable to check your session.',
          );
        }
      } finally {
        if (!cancelled) setIsCheckingSession(false);
      }
    }

    void restoreSession();
    return () => { cancelled = true; };
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setLogoutError('');
    setIsLoggingOut(true);
    try {
      await logout();
      // End the server session before clearing the signed-in interface.
      setUser(null);
    } catch (error) {
      setLogoutError(
        error instanceof Error ? error.message : 'Unable to sign out.',
      );
    } finally {
      setIsLoggingOut(false);
    }
  };

  const dashboardPath = user?.role === 'admin' ? '/admin' : '/dashboard';
  const sessionReady = !isCheckingSession && !sessionError;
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
        {sessionReady && (user ? (
          <>
            <NavLink to="/profile">Profile</NavLink>
            <NavLink to={dashboardPath}>Dashboard</NavLink>
            <button type="button" onClick={handleLogout} disabled={isLoggingOut}>
              {isLoggingOut ? 'Signing out…' : 'Logout'}
            </button>
          </>
        ) : (
          <>
            <NavLink to="/login">Login</NavLink>
            <NavLink to="/register">Register</NavLink>
          </>
        ))}
      </nav>

      {logoutError && <p role="alert">{logoutError}</p>}

      {isCheckingSession ? (
        <p role="status">Checking your session…</p>
      ) : sessionError ? (
        <div>
          <p role="alert">{sessionError}</p>
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      ) : (
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/profile"
            element={user ? <Profile /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/register"
            element={user ? <Navigate to={dashboardPath} replace /> : <Register />}
          />
          <Route
            path="/login"
            element={user ? <Navigate to={dashboardPath} replace /> : <Login setUser={setUser} />}
          />
          <Route
            path="/admin"
            element={user?.role === 'admin'
              ? <AdminDashboard key={user.id} user={user} />
              : <Navigate to={user ? '/dashboard' : '/login'} replace />}
          />
          <Route
            path="/dashboard"
            element={user?.role === 'member'
              ? <MemberDashboard key={user.id} user={user} />
              : <Navigate to={user ? '/admin' : '/login'} replace />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </div>
  );
}

export default App;
