import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Avatar from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';
import { adminUserService } from '@/services/adminService';
import { getErrorMessage } from '@/services/api';

export default function AdminUsers() {
  const { user } = useAuth();
  const { socket } = useNotifications();
  const [users, setUsers] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewingId, setReviewingId] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try { setUsers(await adminUserService.list()); } catch (e) { setError(getErrorMessage(e)); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!socket) return undefined;
    const handleActivity = (activity) => {
      if (activity?.type === 'admin:signup_requested') load();
    };
    socket.on('activity:new', handleActivity);
    return () => socket.off('activity:new', handleActivity);
  }, [socket]);
  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const updateRole = async (account, role) => { try { await adminUserService.setRole(account.id || account._id, role); await load(); } catch (e) { setError(getErrorMessage(e)); } };
  const updateStatus = async (account, active) => { try { await adminUserService.setStatus(account.id || account._id, active); await load(); } catch (e) { setError(getErrorMessage(e)); } };
  const reviewSignup = async (account, status) => {
    const id = account.id || account._id;
    setReviewingId(id);
    try { await adminUserService.reviewSignup(id, status); await load(); }
    catch (e) { setError(getErrorMessage(e)); }
    finally { setReviewingId(''); }
  };

  const filtered = users.filter((account) =>
    `${account.fullName} ${account.email}`.toLowerCase().includes(q.trim().toLowerCase())
  );
  const pendingUsers = filtered.filter((account) => account.approvalStatus === 'pending');
  const managedUsers = filtered.filter((account) => account.approvalStatus !== 'pending');

  return <>
    <PageHeader title="User Accounts" description="Review public signup requests and manage approved accounts." />
    {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}
    <div className="relative mb-4 max-w-md">
      <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
      <Input className="pl-9" placeholder="Search registered users by name or email..." value={q} onChange={(e) => setQ(e.target.value)} />
    </div>
    {loading ? <Loading text="Loading accounts..." /> : error ? <ErrorState message={error} onRetry={load} /> : filtered.length === 0 ? <EmptyState text="No users found." /> :
      <div className="space-y-6">
        {pendingUsers.length > 0 && <section>
          <h2 className="mb-3 text-lg font-semibold">Pending signup requests ({pendingUsers.length})</h2>
          <div className="grid gap-3">{pendingUsers.map((account) => {
            const accountId = account.id || account._id;
            return (
              <Card key={accountId}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar user={account} className="h-10 w-10 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{account.fullName}</p>
                      <p className="truncate text-sm text-muted-foreground">{account.email}</p>
                    </div>
                    <Badge variant="outline">Pending approval</Badge>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" disabled={reviewingId === accountId} onClick={() => reviewSignup(account, 'approved')}>
                      {reviewingId === accountId ? 'Reviewing...' : 'Approve'}
                    </Button>
                    <Button type="button" size="sm" variant="destructive" disabled={reviewingId === accountId} onClick={() => reviewSignup(account, 'rejected')}>
                      Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}</div>
        </section>}
        {managedUsers.length > 0 && <section>
          <h2 className="mb-3 text-lg font-semibold">Accounts</h2>
          <div className="grid gap-3">{managedUsers.map((account) => {
            const accountId = account.id || account._id;
            const isApproved = !account.approvalStatus || account.approvalStatus === 'approved';
            const isCurrentUser = accountId === (user.id || user._id);
            return (
              <Card key={accountId}>
                <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_180px_180px] sm:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar user={account} className="h-10 w-10 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-medium">{account.fullName}</p>
                        {account.alreadyEmployee && <Badge variant="outline" className="text-[11px] text-emerald-700">Employee</Badge>}
                        {account.approvalStatus === 'rejected' && <Badge variant="outline">Rejected</Badge>}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">{account.email}</p>
                    </div>
                  </div>
                  <Select value={account.role} disabled={isCurrentUser || !isApproved} onChange={(e) => updateRole(account, e.target.value)}>
                    <option value="user">User</option>
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="admin">Admin</option>
                  </Select>
                  <Select value={account.active ? 'active' : 'disabled'} disabled={isCurrentUser || !isApproved} onChange={(e) => updateStatus(account, e.target.value === 'active')}>
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                  </Select>
                </CardContent>
              </Card>
            );
          })}</div>
        </section>}
      </div>}
  </>;
}
