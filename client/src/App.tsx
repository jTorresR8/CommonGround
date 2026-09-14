import { Routes, Route, Link } from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import Profile from './pages/Profile';
import './App.css';

function App() {
  return (
    <div className="app-shell">
      <h1>CommonGround</h1>

      <nav
        className="app-nav"
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <Link to="/" style={{ display: 'inline-block' }}>Home</Link>
        <Link to="/login" style={{ display: 'inline-block' }}>Login</Link>
        <Link to="/profile" style={{ display: 'inline-block' }}>Profile</Link>
      </nav>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/profile" element={<Profile />} />
      </Routes>
    </div>
  );
}

export default App;