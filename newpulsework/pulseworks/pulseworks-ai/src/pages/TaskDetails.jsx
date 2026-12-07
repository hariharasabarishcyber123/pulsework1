import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Pencil, Trash2, User } from 'lucide-react';
import { Loading, ErrorState } from '@/components/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import useFetch from '@/hooks/useFetch';
import { taskService } from '@/services/taskService';
import { getErrorMessage } from '@/services/api';
import { PRIORITY_VARIANT, STATUS_VARIANT, formatDate } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';

export default function TaskDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: task, loading, error, refetch } = useFetch(() => taskService.get(id), [id]);

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const userId = user?.id || user?._id;
  const creatorId = task.creator?.id || task.creator?._id || task.creator;
  const linkedUserId = task.assignedTo?.linkedUser?.id || task.assignedTo?.linkedUser?._id || task.assignedTo?.linkedUser;
  const canManage = user?.role === 'admin' || creatorId === userId;
  const canEdit = canManage || linkedUserId === userId;
  const remove = async () => {
    if (!window.confirm('Delete this task?')) return;
    try { await taskService.remove(id); navigate('/tasks'); } catch (e) { alert(getErrorMessage(e)); }
  };
  const Row = ({ icon: Icon, label, children }) => (
    <div className="flex items-start gap-3"><Icon className="mt-0.5 h-4 w-4 text-muted-foreground" /><div><p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p><div className="font-medium">{children}</div></div></div>
  );

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-4"><Link to="/tasks"><ArrowLeft className="h-4 w-4" />Back to tasks</Link></Button>
      <Card className="mx-auto max-w-3xl">
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
          <CardTitle className="text-2xl">{task.title}</CardTitle>
          <div className="flex gap-2"><Badge variant={PRIORITY_VARIANT[task.priority]}>{task.priority} priority</Badge><Badge variant={STATUS_VARIANT[task.status]}>{task.status}</Badge></div>
        </CardHeader>
        <CardContent className="space-y-6">
          {task.image?.url && <img src={task.image.url} alt={task.title} className="max-h-[28rem] w-full rounded-md object-cover" />}
          <p className="text-muted-foreground">{task.description}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Row icon={User} label="Assigned to">{task.assignedTo?.name || 'Unassigned'}<span className="block text-sm font-normal text-muted-foreground">{task.assignedTo?.email}</span></Row>
            <Row icon={CalendarDays} label="Due date">{formatDate(task.dueDate)}</Row>
          </div>
          <div className="flex justify-end gap-2 border-t pt-4">
            {canEdit && <Button asChild variant="outline"><Link to={`/tasks/${id}/edit`}><Pencil className="h-4 w-4" />{canManage ? 'Edit' : 'Update status'}</Link></Button>}
            {canManage && <Button variant="destructive" onClick={remove}><Trash2 className="h-4 w-4" />Delete</Button>}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
