import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';
import { register } from '../api/authService';

function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);

  const handleRegister = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setError('');

    try {
      await register(email, password);
      setIsRegistered(true);
    } catch (registerError) {
      setError(
        registerError instanceof Error
          ? registerError.message
          : 'Unable to create your account.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-panel">
        <p className="profile-eyebrow">Join CommonGround</p>
        <h2>Create your account</h2>
        <p className="auth-intro">
          Start building connections around the things you care about.
        </p>

        {isRegistered ? (
          <div className="auth-success">
            <p role="status">Account created successfully.</p>
            <Link to="/login">Log in to continue</Link>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleRegister} aria-busy={isSubmitting}>
            <label htmlFor="register-email">Email</label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
            />

            <label htmlFor="register-password">Password</label>
            <input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              aria-describedby="password-help"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isSubmitting}
            />
            <p id="password-help" className="auth-help">
              Use between 8 and 128 characters.
            </p>

            {error && <p className="auth-error" role="alert">{error}</p>}

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        )}

        {!isRegistered && (
          <p className="auth-footer">
            Already have an account? <Link to="/login">Log in</Link>
          </p>
        )}
      </div>
    </section>
  );
}

export default Register;
