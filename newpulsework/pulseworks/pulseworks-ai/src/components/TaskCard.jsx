import { Link } from 'react-router-dom';
import { CalendarDays, Eye, Pencil, Trash2, User } from 'lucide-react';
import { Card, CardContent } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { PRIORITY_VARIANT, STATUS_VARIANT, formatDate } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';

export default function TaskCard({ task, onDelete }) {
  const { user } = useAuth();
  const userId = user?.id || user?._id;
  const creatorId = task.creator?.id || task.creator?._id || task.creator;
  const linkedUserId = task.assignedTo?.linkedUser?.id || task.assignedTo?.linkedUser?._id || task.assignedTo?.linkedUser;
  const canManage = user?.role === 'admin' || creatorId === userId;
  const canEdit = canManage || linkedUserId === userId;
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="flex h-full flex-col gap-3 p-5">
        {task.image?.url && (
          <img src={task.image.url} alt={task.title} loading="lazy" className="h-40 w-full rounded-md object-cover" />
        )}
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-snug">{task.title}</h3>
          <Badge variant={PRIORITY_VARIANT[task.priority]}>{task.priority}</Badge>
        </div>
        <p className="line-clamp-2 text-sm text-muted-foreground">{task.description}</p>
        <div className="mt-auto space-y-1 text-xs text-muted-foreground">
          <p className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" />{task.assignedTo?.name || task.assignedTo?.fullName || 'Unassigned'}</p>
          <p className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />Due {formatDate(task.dueDate)}</p>
        </div>
        <div className="flex items-center justify-between border-t pt-3">
          <Badge variant={STATUS_VARIANT[task.status]}>{task.status}</Badge>
          <div className="flex">
            <Button asChild variant="ghost" size="icon" title="View"><Link to={`/tasks/${task.id || task._id}`}><Eye className="h-4 w-4" /></Link></Button>
            {canEdit && <Button asChild variant="ghost" size="icon" title={canManage ? 'Edit task' : 'Update task status'}><Link to={`/tasks/${task.id || task._id}/edit`}><Pencil className="h-4 w-4" /></Link></Button>}
            {canManage && onDelete && <Button variant="ghost" size="icon" title="Delete" onClick={() => onDelete(task)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
