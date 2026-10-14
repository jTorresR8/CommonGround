import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { type User } from '../App';

interface LoginProps {
  setUser: (user: User) => void;
}

function Login({ setUser }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const handleMockLogin = (role: string) => {
    setUser({ email, role });
    if (role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/dashboard');
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '300px', margin: '0 auto' }}>
      <h2>Login</h2>
      <input 
        type="email" 
        placeholder="Email" 
        value={email} 
        onChange={(e) => setEmail(e.target.value)} 
        style={{ display: 'block', margin: '10px 0', width: '100%', padding: '8px' }} 
      />
      <input 
        type="password" 
        placeholder="Password" 
        value={password} 
        onChange={(e) => setPassword(e.target.value)} 
        style={{ display: 'block', margin: '10px 0', width: '100%', padding: '8px' }} 
      />
      
      <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
        <button onClick={() => handleMockLogin('member')}>Login as Member</button>
        <button onClick={() => handleMockLogin('admin')}>Login as Admin</button>
      </div>
      
      <p style={{ marginTop: '15px', fontSize: '14px' }}>
        Don't have an account? <Link to="/register">Register here</Link>
      </p>
    </div>
  );
}

export default Login;