import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '@/components/PageHeader';
import TaskForm from '@/components/TaskForm';
import { Card, CardContent } from '@/components/ui/card';
import { taskService } from '@/services/taskService';
import { getErrorMessage } from '@/services/api';

export default function CreateTask() {
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const handleCreate = async (data, _reset, imageFile) => {
    setError('');
    try { await taskService.create(data, imageFile); navigate('/tasks'); }
    catch (e) { setError(getErrorMessage(e)); }
  };

  return (
    <>
      <PageHeader title="Create New Task" description="Fill in the details below to add a task." />
      <Card className="mx-auto max-w-2xl"><CardContent className="p-6">
        {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}
        <TaskForm onSubmit={handleCreate} submitLabel="Create Task" onCancel={() => navigate(-1)} />
      </CardContent></Card>
    </>
  );
}
