import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import ClockFlow from './ClockFlow';

export default function AttendanceScanPage() {
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  if (user?.role !== 'staff' && user?.is_branch_head !== true) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warmcream p-5">
        <section className="card w-full max-w-md text-center">
          <h1 className="font-display text-xl font-semibold">Staff attendance</h1>
          <p role="alert" className="mt-2 text-sm text-charcoal/65">Only active staff accounts can clock in or out.</p>
          <button type="button" className="btn-secondary mt-5" onClick={() => navigate(-1)}>Go back</button>
        </section>
      </div>
    );
  }

  return <ClockFlow initialToken={token} onClose={() => navigate(`/${user.account_code}/v1`, { replace: true })} />;
}
