import { useState, type SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { adminLogin, login, type User } from '../api/authService';

interface LoginProps {
  setUser: (user: User) => void;
}

function Login({ setUser }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAdminLogin, setIsAdminLogin] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setError('');

    try {
      const user = isAdminLogin
        ? await adminLogin(email, password)
        : await login(email, password);
      setPassword('');
      setUser(user);
      navigate(user.role === 'admin' ? '/admin' : '/onboarding', { replace: true });
    } catch (loginError) {
      setError(
        loginError instanceof Error ? loginError.message : 'Unable to sign in.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-panel">
        <button
          type="button"
          className="auth-admin-toggle"
          onClick={() => {
            setIsAdminLogin((current) => !current);
            setError('');
          }}
        >
          {isAdminLogin ? 'Member' : 'Admin'}
        </button>
        <p className="profile-eyebrow">Welcome back</p>
        <h2>{isAdminLogin ? 'Admin log in' : 'Log in to CommonGround'}</h2>
        <p className="auth-intro">
          Continue finding the people and communities you connect with.
        </p>
        <form className="auth-form" onSubmit={handleLogin} aria-busy={isSubmitting}>
          <label htmlFor="login-email">{isAdminLogin ? 'Admin email' : 'Email'}</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={isSubmitting}
          />

          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isSubmitting}
          />

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : isAdminLogin ? 'Admin log in' : 'Log in'}
          </button>
        </form>

        <p className="auth-footer">
          Don&apos;t have an account? <Link to="/register">Create one</Link>
        </p>
      </div>
    </section>
  );
}

export default Login;
