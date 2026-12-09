import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, MessageSquare, Pencil, Send, Trash2, User } from 'lucide-react';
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
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [savingComment, setSavingComment] = useState(false);

  useEffect(() => {
    setComments(task?.comments || []);
  }, [task]);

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
  const addComment = async (event) => {
    event.preventDefault();
    setCommentError('');
    setSavingComment(true);
    try {
      const comment = await taskService.addComment(id, commentText);
      setComments((current) => [...current, comment]);
      setCommentText('');
    } catch (requestError) {
      setCommentError(getErrorMessage(requestError));
    } finally {
      setSavingComment(false);
    }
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
          <section className="space-y-4 border-t pt-5" aria-labelledby="task-comments-heading">
            <h2 id="task-comments-heading" className="flex items-center gap-2 font-semibold">
              <MessageSquare className="h-4 w-4" />Comments ({comments.length})
            </h2>
            {comments.length > 0 ? (
              <ul className="space-y-3">
                {comments.map((comment) => (
                  <li key={comment.id || comment._id} className="rounded-md border p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{comment.author?.fullName || 'Team member'}</span>
                      <time className="text-xs text-muted-foreground">
                        {comment.createdAt ? new Date(comment.createdAt).toLocaleString() : ''}
                      </time>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{comment.text}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No comments yet.</p>
            )}
            <form onSubmit={addComment} className="space-y-2">
              <textarea
                className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                maxLength={1000}
                placeholder="Add a comment for your team…"
                aria-label="Add a task comment"
                required
              />
              {commentError && <p role="alert" className="text-sm text-destructive">{commentError}</p>}
              <div className="flex justify-end">
                <Button type="submit" disabled={savingComment || !commentText.trim()}>
                  <Send className="h-4 w-4" />{savingComment ? 'Sending…' : 'Add comment'}
                </Button>
              </div>
            </form>
          </section>
          <div className="flex justify-end gap-2 border-t pt-4">
            {canEdit && <Button asChild variant="outline"><Link to={`/tasks/${id}/edit`}><Pencil className="h-4 w-4" />{canManage ? 'Edit' : 'Update status'}</Link></Button>}
            {canManage && <Button variant="destructive" onClick={remove}><Trash2 className="h-4 w-4" />Delete</Button>}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
