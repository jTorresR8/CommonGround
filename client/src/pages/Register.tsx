import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';

function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('member');

  const handleRegister = (e: SubmitEvent) => {
    e.preventDefault();
    console.log("Submitting new user:", { email, password, role });
    alert("Registration sent! Check console.");
  };

  return (
    <div style={{ padding: '20px', maxWidth: '300px', margin: '0 auto' }}>
      <h2>Create Account</h2>
      <form onSubmit={handleRegister}>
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
        <select 
          value={role} 
          onChange={(e) => setRole(e.target.value)} 
          style={{ display: 'block', margin: '10px 0', width: '100%', padding: '8px' }}
        >
          <option value="member">Standard Member</option>
          <option value="admin">Administrator</option>
        </select>
        <button type="submit" style={{ marginTop: '10px', width: '100%' }}>Register</button>
      </form>
      <p style={{ marginTop: '15px', fontSize: '14px' }}>
        Already have an account? <Link to="/login">Login here</Link>
      </p>
    </div>
  );
}

export default Register;