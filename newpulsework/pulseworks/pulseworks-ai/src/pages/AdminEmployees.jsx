import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import PageHeader from '@/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { useAuth } from '@/context/AuthContext';
import { employeeService } from '@/services/adminService';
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

  const load = async () => {
    setLoading(true); setError('');
    try { setItems(await employeeService.list({ q, department, status })); } catch (e) { setError(getErrorMessage(e)); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [q, department, status]);
  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault(); setError('');
    try {
      await employeeService.create({ ...form, linkedUser: form.linkedUser || null });
      setForm({ name: '', email: '', department: '', designation: '', status: 'active', linkedUser: '' });
      await load();
    } catch (e) { setError(getErrorMessage(e)); }
  };
  const remove = async (employee) => {
    if (!window.confirm(`Remove "${employee.name}"?`)) return;
    try { await employeeService.remove(employee.id || employee._id); await load(); } catch (e) { setError(getErrorMessage(e)); }
  };

  return <>
    <PageHeader title="Employees" description="Manage employee records and account links." />
    {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}
    <Card className="mb-6"><CardContent className="p-5">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {['name','email','department','designation'].map((field) => <Input key={field} required type={field === 'email' ? 'email' : 'text'} value={form[field]} placeholder={field[0].toUpperCase()+field.slice(1)} onChange={(e) => setForm({ ...form, [field]: e.target.value })} />)}
        <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option></Select>
        <Button type="submit">Add employee</Button>
      </form>
    </CardContent></Card>
    <div className="mb-4 grid gap-3 sm:grid-cols-3"><Input placeholder="Search name, email or designation" value={q} onChange={(e) => setQ(e.target.value)} /><Input placeholder="Department" value={department} onChange={(e) => setDepartment(e.target.value)} /><Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></Select></div>
    {loading ? <Loading text="Loading employees..." /> : error ? <ErrorState message={error} onRetry={load} /> : items.length === 0 ? <EmptyState text="No employees found." /> :
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((employee) => <Card key={employee.id || employee._id}><CardContent className="p-5"><h3 className="font-semibold">{employee.name}</h3><p className="text-sm text-muted-foreground">{employee.email}</p><p className="mt-2 text-sm">{employee.department} · {employee.designation}</p><p className="mt-2 text-xs capitalize">{employee.status} · {employee.linkedUser ? 'Account linked' : 'No linked account'}</p><Button className="mt-4" type="button" variant="outline" size="sm" onClick={() => remove(employee)}>Delete</Button></CardContent></Card>)}</div>}
  </>;
}
