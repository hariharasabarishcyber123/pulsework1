import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Search } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import TaskCard from '@/components/TaskCard';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import useFetch from '@/hooks/useFetch';
import { taskService } from '@/services/taskService';
import { getErrorMessage } from '@/services/api';
import { PRIORITIES, STATUSES } from '@/lib/utils';

export default function Tasks() {
  const { data: tasks, setData, loading, error, refetch } = useFetch(() => taskService.list());
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');

  const filtered = useMemo(() => (tasks || []).filter((t) =>
    (!q || `${t.title} ${t.description} ${t.assignedTo?.name || t.assignedTo?.fullName || ''}`.toLowerCase().includes(q.toLowerCase())) &&
    (!status || t.status === status) && (!priority || t.priority === priority)), [tasks, q, status, priority]);

  const onDelete = async (task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    try { const id = task.id || task._id; await taskService.remove(id); setData((prev) => prev.filter((t) => (t.id || t._id) !== id)); }
    catch (e) { alert(getErrorMessage(e)); }
  };

  return (
    <>
      <PageHeader title="Tasks" description="Search, filter and manage all tasks."
        actions={<Button asChild><Link to="/tasks/new"><PlusCircle className="h-4 w-4" />New Task</Link></Button>} />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_180px_180px]">
        <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search tasks..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>
        <Select value={priority} onChange={(e) => setPriority(e.target.value)}><option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</Select>
      </div>
      {loading ? <Loading text="Loading tasks..." /> : error ? <ErrorState message={error} onRetry={refetch} />
        : filtered.length === 0 ? <EmptyState text="No tasks match your filters." />
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((t) => <TaskCard key={t.id || t._id} task={t} onDelete={onDelete} />)}</div>}
    </>
  );
}
