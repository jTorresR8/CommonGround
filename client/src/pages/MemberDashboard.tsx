import { type User } from '../App';

interface DashboardProps {
  user: User;
}

function MemberDashboard({ user }: DashboardProps) {
  return (
    <div style={{ padding: '20px' }}>
      <h2>Member Dashboard</h2>
      <p>Welcome, {user.email || 'Member'}!</p>
      <p>View is only accessible to standard members. </p>
    </div>
  );
}

export default MemberDashboard;