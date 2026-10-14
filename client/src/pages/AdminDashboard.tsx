import {type User } from '../App';

interface DashboardProps {
  user: User;
}

function AdminDashboard({ user }: DashboardProps) {
  return (
    <div style={{ padding: '20px' }}>
      <h2>Administrator Dashboard</h2>
      <p>Welcome, {user.email || 'Admin'}!</p>
      <p>View only accessible to administrators. This is where the UI for managing the system and viewing reported user accounts will be added.</p>
    </div>
  );
}

export default AdminDashboard;