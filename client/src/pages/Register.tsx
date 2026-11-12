import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';
import { register } from '../api/authService';

function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);

  const handleRegister = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (isSubmitting) return;

    setIsSubmitting(true);
    setError('');

    try {
      await register(email, password);
      setIsRegistered(true);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'unable to create your account.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '300px', margin: '0 auto' }}>
      <h2>Create Account</h2>

      {isRegistered ? (
        <div>
          <p role = 'status'>Account created successfully! You can now sign in. </p>
          <Link to="/login">Go to login</Link>
          </div>
          ) : (
            <>
      <form onSubmit={handleRegister} aria-busy={isSubmitting}>
        <label htmlFor='register-email'>Email:</label>
        <input
          id='register-email'
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isSubmitting}
          style={{ display: 'block',
            margin: '10px 0',
            width: '100%',
            padding: '8px',
            boxSizing: 'border-box'}}
        />
        <label htmlFor='register-password'>Password:</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          aria-describedby="password-help"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          style={{ display: 'block',
            margin: '10px 0',
            width: '100%',
            padding: '8px',
            boxSizing: 'border-box'
        }}
        />
        <p id="password-help">
          Use at between 8 and 128 characters.
        </p>

        {error && <p role='alert'>{error}</p>}

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p style={{ marginTop: '15px', fontSize: '14px' }}>
        Already have an account? <Link to="/login">Login here</Link>
      </p>
      </>
      )}
    </div>
  );
}

export default Register;
