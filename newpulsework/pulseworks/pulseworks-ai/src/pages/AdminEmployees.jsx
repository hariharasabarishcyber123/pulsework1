import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, Search, UserCheck, X } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Avatar from '@/components/Avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { useAuth } from '@/context/AuthContext';
import { adminUserService, employeeService } from '@/services/adminService';
import { getErrorMessage } from '@/services/api';

export default function AdminEmployees() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState({ name: '', email: '', department: '', designation: '', status: 'active', linkedUser: '' });

  const [userQuery, setUserQuery] = useState('');
  const [userMatches, setUserMatches] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const load = async () => {
    setLoading(true); setError('');
    try { setItems(await employeeService.list({ q, department, status })); } catch (e) { setError(getErrorMessage(e)); } finally { setLoading(false); }
  };

  useEffect(() => {
    if (user?.role === 'admin') load();
  }, [q, department, status, user?.role]);

  useEffect(() => {
    if (user?.role !== 'admin') return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const results = await adminUserService.list({
          ...(userQuery.trim() ? { q: userQuery.trim() } : {}),
          active: 'true',
        });
        if (active) setUserMatches(results);
      } catch {
        if (active) setUserMatches([]);
      } finally {
        if (active) setSearchingUsers(false);
      }
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [userQuery, user?.role]);

  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const selectRegisteredUser = (account) => {
    setForm((prev) => ({
      ...prev,
      name: account.fullName || prev.name,
      email: account.email,
      linkedUser: account.id || account._id,
    }));
    setError('');
  };

  const clearSelectedUser = () => {
    setForm((prev) => ({ ...prev, name: '', email: '', linkedUser: '' }));
  };

  const submit = async (e) => {
    e.preventDefault(); setError('');
    try {
      await employeeService.create({ ...form, linkedUser: form.linkedUser || null });
      setForm({ name: '', email: '', department: '', designation: '', status: 'active', linkedUser: '' });
      setUserQuery('');
      const refreshedUsers = await adminUserService.list({ active: 'true' }).catch(() => []);
      setUserMatches(refreshedUsers);
      await load();
    } catch (e) { setError(getErrorMessage(e)); }
  };

  const remove = async (employee) => {
    if (!window.confirm(`Remove "${employee.name}"?`)) return;
    try {
      await employeeService.remove(employee.id || employee._id);
      const refreshedUsers = await adminUserService.list({ ...(userQuery.trim() ? { q: userQuery.trim() } : {}), active: 'true' }).catch(() => []);
      setUserMatches(refreshedUsers);
      await load();
    } catch (e) { setError(getErrorMessage(e)); }
  };

  const availableMatches = userMatches.filter((u) => !u.alreadyEmployee);

  return <>
    <PageHeader title="Employees" description="Only registered user accounts can be added as employees to your team." />
    {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}

    <Card className="mb-6">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Add Registered User as Employee</CardTitle>
        <CardDescription>Search by registered email or name below, select the user, then fill in department and designation.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="relative max-w-lg">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              className="pl-9"
              placeholder="Search registered user by email or name (e.g. dhanush@gmail.com)..."
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
            />
          </div>

          {searchingUsers ? (
            <p className="text-xs text-muted-foreground">Searching registered users...</p>
          ) : userMatches.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {userQuery.trim()
                ? `No registered active user found matching "${userQuery.trim()}". They must register first.`
                : 'No registered active users found.'}
            </p>
          ) : (
            <div className="grid max-h-52 gap-2 overflow-y-auto rounded-md border bg-muted/20 p-2 sm:grid-cols-2 lg:grid-cols-3">
              {userMatches.map((account) => {
                const accountId = account.id || account._id;
                const isSelected = form.linkedUser === accountId;
                return (
                  <div
                    key={accountId}
                    className={`flex items-center justify-between gap-2 rounded-md border bg-background p-2.5 text-sm ${isSelected ? 'border-primary ring-1 ring-primary' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar user={account} className="h-8 w-8 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate font-medium leading-tight">{account.fullName}</p>
                        <p className="truncate text-xs text-muted-foreground">{account.email}</p>
                      </div>
                    </div>
                    {account.alreadyEmployee ? (
                      <Badge variant="secondary" className="shrink-0 text-[11px]">Added</Badge>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? 'default' : 'outline'}
                        onClick={() => selectRegisteredUser(account)}
                      >
                        {isSelected ? <><CheckCircle2 className="h-3.5 w-3.5" />Selected</> : 'Select'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!searchingUsers && userMatches.length > 0 && availableMatches.length === 0 && !userQuery.trim() && (
            <p className="text-xs text-muted-foreground">All active registered users are already added as employees.</p>
          )}
        </div>

        {form.linkedUser && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <span className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 shrink-0" />
              Selected registered user: <strong>{form.name}</strong> ({form.email})
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={clearSelectedUser}>
              <X className="h-4 w-4" />Clear
            </Button>
          </div>
        )}

        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Input
            required
            type="text"
            value={form.name}
            placeholder="Name"
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            required
            type="email"
            value={form.email}
            placeholder="Registered email"
            onChange={(e) => setForm({ ...form, email: e.target.value, linkedUser: '' })}
          />
          <Input
            required
            type="text"
            value={form.department}
            placeholder="Department"
            onChange={(e) => setForm({ ...form, department: e.target.value })}
          />
          <Input
            required
            type="text"
            value={form.designation}
            placeholder="Designation"
            onChange={(e) => setForm({ ...form, designation: e.target.value })}
          />
          <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Button type="submit">Add employee</Button>
        </form>
      </CardContent>
    </Card>

    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <Input placeholder="Filter added employees by name, email or designation" value={q} onChange={(e) => setQ(e.target.value)} />
      <Input placeholder="Filter by department" value={department} onChange={(e) => setDepartment(e.target.value)} />
      <Select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All status</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </Select>
    </div>

    {loading ? <Loading text="Loading employees..." /> : error ? <ErrorState message={error} onRetry={load} /> : items.length === 0 ? <EmptyState text="No added employees match your filter." /> :
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((employee) => (
          <Card key={employee.id || employee._id}>
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar user={{ fullName: employee.name, profileImage: employee.linkedUser?.profileImage }} className="h-10 w-10 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{employee.name}</h3>
                    <p className="truncate text-sm text-muted-foreground">{employee.email}</p>
                  </div>
                </div>
                {employee.linkedUser && (
                  <Badge variant="outline" className="shrink-0 text-emerald-700">Registered</Badge>
                )}
              </div>
              <p className="mt-3 text-sm">{employee.department} · {employee.designation}</p>
              <p className="mt-1 text-xs capitalize text-muted-foreground">{employee.status} · {employee.linkedUser ? `${employee.linkedUser.role} account` : 'Not registered'}</p>
              <Button className="mt-4" type="button" variant="outline" size="sm" onClick={() => remove(employee)}>Delete</Button>
            </CardContent>
          </Card>
        ))}
      </div>}
  </>;
}
