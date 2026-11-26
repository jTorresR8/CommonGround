import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import Profile from './pages/Profile';
import Register from './pages/Register';
import MemberDashboard from './pages/MemberDashboard';
import AdminDashboard from './pages/AdminDashboard';
import Onboarding from './pages/Onboarding';
import Clubs from './pages/Clubs';
import ClubBoard from './pages/ClubBoard';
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
  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.localStorage.getItem('common-ground-sidebar') !== 'closed',
  );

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

  useEffect(() => {
    window.localStorage.setItem(
      'common-ground-sidebar',
      sidebarOpen ? 'open' : 'closed',
    );
  }, [sidebarOpen]);

  return (
    <div className={`app-shell${user ? ' app-shell-authenticated' : ''}${sidebarOpen ? '' : ' sidebar-collapsed'}`}>
      <aside id="app-sidebar" className="app-sidebar">
        <div className="app-brand">
          <span>CommonGround</span>
        </div>
        <nav className="app-sidebar-nav" aria-label="Main navigation">
          {user?.role !== 'admin' && (
            <NavLink to="/">
              <span aria-hidden="true">⌂</span>
              Home
            </NavLink>
          )}
          {sessionReady && (user ? (
            <>
              <NavLink to={dashboardPath}>
                <span aria-hidden="true">◈</span>
                Dashboard
              </NavLink>
              {user.role === 'member' && (
                <>
                  <NavLink to="/profile">
                    <span aria-hidden="true">○</span>
                    My profiles
                  </NavLink>
                  <NavLink to="/clubs">
                    <span aria-hidden="true">◇</span>
                    Clubs
                  </NavLink>
                </>
              )}
            </>
          ) : (
            <>
              <NavLink to="/login">
                <span aria-hidden="true">→</span>
                Log in
              </NavLink>
              <NavLink to="/register">
                <span aria-hidden="true">+</span>
                Register
              </NavLink>
            </>
          ))}
        </nav>
        {user && (
          <div className="app-sidebar-footer">
            <div className="app-sidebar-user">
              <span className="app-sidebar-avatar" aria-hidden="true">
                {user.email.charAt(0).toUpperCase()}
              </span>
              <span>{user.email}</span>
            </div>
            <button type="button" className="app-logout" onClick={handleLogout} disabled={isLoggingOut}>
              <span aria-hidden="true">↪</span>
              {isLoggingOut ? 'Signing out…' : 'Log out'}
            </button>
          </div>
        )}
      </aside>

      <main className="app-main">
        <header className="app-header">
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setSidebarOpen((current) => !current)}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
          >
            <span aria-hidden="true">{sidebarOpen ? '‹' : '›'}</span>
            <span>{sidebarOpen ? 'Hide menu' : 'Show menu'}</span>
          </button>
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
            <Route
              path="/"
              element={user?.role === 'admin' ? <Navigate to="/admin" replace /> : <Home key={user?.id ?? 'guest'} user={user} />}
            />
            <Route
              path="/profile"
              element={user?.role === 'member' ? <Profile /> : <Navigate to={user ? dashboardPath : '/login'} replace />}
            />
            <Route
              path="/onboarding"
              element={user?.role === 'member' ? <Onboarding /> : <Navigate to={user ? dashboardPath : '/login'} replace />}
            />
            <Route
              path="/profile/:profileId"
              element={user?.role === 'member' ? <Profile /> : <Navigate to={user ? dashboardPath : '/login'} replace />}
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
                : <Navigate to={user ? '/admin' : '/login'} replace />}
            />
            <Route
              path="/dashboard"
              element={user?.role === 'member'
                ? <MemberDashboard key={user.id} user={user} />
                : <Navigate to={user ? '/admin' : '/login'} replace />}
            />
            <Route
              path="/clubs"
              element={user?.role === 'member'
                ? <Clubs key={user.id} />
                : <Navigate to={user ? dashboardPath : '/login'} replace />}
            />
            <Route
              path="/clubs/:clubId"
              element={user?.role === 'member'
                ? <ClubBoard key={user.id} />
                : <Navigate to={user ? dashboardPath : '/login'} replace />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
    </div>
  );
}

export default App;
