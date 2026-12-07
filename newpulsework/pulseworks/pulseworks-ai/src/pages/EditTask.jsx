import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '@/components/PageHeader';
import TaskForm from '@/components/TaskForm';
import { Loading, ErrorState } from '@/components/States';
import { Card, CardContent } from '@/components/ui/card';
import useFetch from '@/hooks/useFetch';
import { taskService } from '@/services/taskService';
import { getErrorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';

export default function EditTask() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [error, setError] = useState('');
  const { data: task, loading, error: loadError, refetch } = useFetch(() => taskService.get(id), [id]);

  if (loading) return <Loading />;
  if (loadError) return <ErrorState message={loadError} onRetry={refetch} />;

  const userId = user?.id || user?._id;
  const creatorId = task.creator?.id || task.creator?._id || task.creator;
  const linkedUserId = task.assignedTo?.linkedUser?.id || task.assignedTo?.linkedUser?._id || task.assignedTo?.linkedUser;
  const isStatusOnly = user?.role !== 'admin' && creatorId !== userId && linkedUserId === userId;
  const defaults = { title: task.title, description: task.description, assignedTo: task.assignedTo?.id || task.assignedTo?._id || '', priority: task.priority, status: task.status, dueDate: task.dueDate?.slice(0, 10) };
  const handleUpdate = async (data, _reset, imageFile, removeImage) => {
    setError('');
    const payload = removeImage && !imageFile ? { ...data, removeImage: true } : data;
    try { await taskService.update(id, payload, imageFile); navigate(`/tasks/${id}`); } catch (e) { setError(getErrorMessage(e)); }
  };

  return (
    <>
      <PageHeader title={isStatusOnly ? 'Update Task Status' : 'Edit Task'} description={task.title} />
      <Card className="mx-auto max-w-2xl"><CardContent className="p-6">
        {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}
        <TaskForm isStatusOnly={isStatusOnly} defaultValues={defaults} existingImageUrl={task.image?.url} onSubmit={handleUpdate} submitLabel={isStatusOnly ? 'Update Status' : 'Save Changes'} onCancel={() => navigate(-1)} />
      </CardContent></Card>
    </>
  );
}
