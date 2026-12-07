import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import PageHeader from '@/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { useAuth } from '@/context/AuthContext';
import { adminUserService } from '@/services/adminService';
import { getErrorMessage } from '@/services/api';

export default function AdminUsers() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => { setLoading(true); setError(''); try { setUsers(await adminUserService.list()); } catch (e) { setError(getErrorMessage(e)); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);
  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  const updateRole = async (account, role) => { try { await adminUserService.setRole(account.id || account._id, role); await load(); } catch (e) { setError(getErrorMessage(e)); } };
  const updateStatus = async (account, active) => { try { await adminUserService.setStatus(account.id || account._id, active); await load(); } catch (e) { setError(getErrorMessage(e)); } };
  return <>
    <PageHeader title="User Accounts" description="New registrations are regular users. Role and status changes apply immediately." />
    {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}
    {loading ? <Loading text="Loading accounts..." /> : error ? <ErrorState message={error} onRetry={load} /> : users.length === 0 ? <EmptyState text="No users found." /> :
      <div className="grid gap-3">{users.map((account) => <Card key={account.id || account._id}><CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_180px_180px] sm:items-center"><div><p className="font-medium">{account.fullName}</p><p className="text-sm text-muted-foreground">{account.email}</p></div><Select value={account.role} disabled={(account.id || account._id) === (user.id || user._id)} onChange={(e) => updateRole(account, e.target.value)}><option value="user">User</option><option value="admin">Admin</option></Select><Select value={account.active ? 'active' : 'disabled'} disabled={(account.id || account._id) === (user.id || user._id)} onChange={(e) => updateStatus(account, e.target.value === 'active')}><option value="active">Active</option><option value="disabled">Disabled</option></Select></CardContent></Card>)}</div>}
  </>;
}
