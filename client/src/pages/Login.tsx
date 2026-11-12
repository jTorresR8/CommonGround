import { useState, type SubmitEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {login, type User } from '../api/authService';

interface LoginProps {
  setUser: (user: User) => void;
}

function Login({ setUser }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) return;

    setIsSubmitting(true);
    setError('');

    try {
      const user = await login(email, password);
      setPassword('');
      setUser(user);
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', {
        replace: true,
      });
    } catch (error) {
      setError (
        error instanceof Error ? error.message : 'unable to sign in',
      );
      } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '300px', margin: '0 auto' }}>
      <h2>Login</h2>
      <form onSubmit={handleLogin} aria-busy={isSubmitting}>
        <label htmlFor='login-email'>Email:</label>
      <input
        id='login-email'
        name="email"
        type="email"
        autoComplete="username"
        required
        maxLength={254}
        value={email}
        onChange = {(event) => setEmail(event.target.value)}
        disabled={isSubmitting}
        style={{ display: 'block',
          margin: '10px 0',
          width: '100%',
          padding: '8px',
          boxSizing: 'border-box'
        }}
      />

      <label htmlFor='login-password'>Password:</label>
      <input
        id='login-password'
        name="password"
        type="password"
        autoComplete="current-password"
        required
        maxLength={128}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        disabled={isSubmitting}
        style={{ display: 'block',
          margin: '10px 0',
          width: '100%',
          padding: '8px',
          boxSizing: 'border-box'
        }}
      />

      {error && <p role='alert'>{error} </p>}

      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Signing in...' : 'sign in'}
      </button>

      </form>

      <p style={{ marginTop: '15px', fontSize: '14px' }}>
        Don't have an account? <Link to="/register">Register here</Link>
      </p>
    </div>
  );
}

export default Login;
