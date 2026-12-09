import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, ListTodo, PlusCircle, Loader } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import TaskCard from '@/components/TaskCard';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import useFetch from '@/hooks/useFetch';
import { taskService } from '@/services/taskService';
import { useAuth } from '@/context/AuthContext';
import { PRIORITIES } from '@/lib/utils';

const Stat = ({ icon: Icon, label, value, tone }) => (
  <Card><CardContent className="flex items-center gap-4 p-5">
    <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${tone}`}><Icon className="h-6 w-6" /></div>
    <div><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold">{value}</p></div>
  </CardContent></Card>
);

export default function Dashboard() {
  const { user } = useAuth();
  const { data: tasks, loading, error, refetch } = useFetch(() => taskService.list());
  if (loading) return <Loading text="Loading dashboard..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const count = (s) => tasks.filter((t) => t.status === s).length;
  const done = tasks.length ? Math.round((count('Completed') / tasks.length) * 100) : 0;
  const overdue = tasks.filter((task) => task.status !== 'Completed' && task.dueDate && task.dueDate.slice(0, 10) < new Date().toISOString().slice(0, 10)).length;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <PageHeader title={`${greeting}, ${user?.fullName?.split(' ')[0]} 👋`} description={`Here's what's happening with your team's tasks. ${overdue} overdue.`}
        actions={<Button asChild><Link to="/tasks/new"><PlusCircle className="h-4 w-4" />New Task</Link></Button>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={ListTodo} label="Total Tasks" value={tasks.length} tone="bg-indigo-100 text-indigo-600" />
        <Stat icon={Clock} label="Pending" value={count('Pending')} tone="bg-amber-100 text-amber-600" />
        <Stat icon={Loader} label="In Progress" value={count('In Progress')} tone="bg-sky-100 text-sky-600" />
        <Stat icon={CheckCircle2} label="Completed" value={count('Completed')} tone="bg-emerald-100 text-emerald-600" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">Completion · {done}%</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${done}%` }} /></div>
            {PRIORITIES.map((p) => {
              const n = tasks.filter((t) => t.priority === p).length;
              return (
                <div key={p} className="text-sm"><div className="mb-1 flex justify-between"><span>{p} priority</span><span className="text-muted-foreground">{n}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-violet-400" style={{ width: `${tasks.length ? (n / tasks.length) * 100 : 0}%` }} /></div></div>
              );
            })}
          </CardContent>
        </Card>
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Recent tasks</h2><Link to="/tasks" className="text-sm text-primary hover:underline">View all</Link></div>
          {tasks.length === 0 ? <EmptyState text="No tasks yet.">{<Button asChild size="sm"><Link to="/tasks/new">Create your first task</Link></Button>}</EmptyState>
            : <div className="grid gap-4 sm:grid-cols-2">{tasks.slice(0, 4).map((t) => <TaskCard key={t.id || t._id} task={t} />)}</div>}
        </div>
      </div>
    </>
  );
}
