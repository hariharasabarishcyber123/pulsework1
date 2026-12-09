import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Trash2 } from 'lucide-react';
import { editTaskSchema, statusOnlySchema, taskSchema } from '@/schemas/taskSchema';
import { employeeService } from '@/services/adminService';
import useFetch from '@/hooks/useFetch';
import { PRIORITIES, STATUSES } from '@/lib/utils';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Select } from './ui/select';
import { Button } from './ui/button';
import FormField from './FormField';
import { Loading, ErrorState } from './States';
import { aiService } from '@/services/aiService';
import { getErrorMessage } from '@/services/api';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function TaskForm({ defaultValues, existingImageUrl, onSubmit, submitLabel = 'Create Task', onCancel, isStatusOnly = false }) {
  const { data: employees, loading, error, refetch } = useFetch(
    () => isStatusOnly ? Promise.resolve([]) : employeeService.list({ status: 'active', assignable: 'true' }),
    [isStatusOnly]
  );
  if (loading) return <Loading text="Loading employees..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  return <Form employees={employees} isStatusOnly={isStatusOnly} defaultValues={defaultValues} existingImageUrl={existingImageUrl} onSubmit={onSubmit} submitLabel={submitLabel} onCancel={onCancel} />;
}

function Form({ employees, isStatusOnly, defaultValues, existingImageUrl, onSubmit, submitLabel, onCancel }) {
  const schema = isStatusOnly ? statusOnlySchema : (defaultValues?.title ? editTaskSchema : taskSchema);
  const { register, handleSubmit, reset, getValues, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { title: '', description: '', assignedTo: '', priority: '', dueDate: '', status: '', ...defaultValues },
  });
  const fileInputRef = useRef(null);
  const [imageFile, setImageFile] = useState(null);
  const [imageError, setImageError] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState('');

  useEffect(() => {
    if (!imageFile) {
      setImagePreview('');
      return undefined;
    }
    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);

  const draftDescription = async () => {
    const title = getValues('title')?.trim();
    if (!title) {
      setDraftError('Enter a task title before drafting.');
      return;
    }
    setDraftLoading(true);
    setDraftError('');
    try {
      const result = await aiService.taskDescription({
        title,
        notes: getValues('description') || '',
      });
      setValue('description', result.description, { shouldDirty: true, shouldValidate: true });
    } catch (error) {
      setDraftError(getErrorMessage(error));
    } finally {
      setDraftLoading(false);
    }
  };

  const submit = async (data) => {
    if (imageError) return;
    await onSubmit(isStatusOnly ? { status: data.status } : data, reset, imageFile, removeExistingImage);
  };

  const onImageChange = (event) => {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setImageFile(null);
      setImageError('');
      return;
    }
    if (!IMAGE_TYPES.includes(file.type)) {
      setImageFile(null);
      setImageError('Only JPG, JPEG, PNG or WEBP images are allowed.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setImageFile(null);
      setImageError('Image is too large. Maximum size is 5 MB.');
      return;
    }
    setImageFile(file);
    setRemoveExistingImage(false);
    setImageError('');
  };

  const onRemoveImage = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (imageFile) {
      setImageFile(null);
      setImageError('');
      return;
    }
    if (existingImageUrl) setRemoveExistingImage(true);
  };

  const activePreviewUrl = imagePreview || (!removeExistingImage ? existingImageUrl : '');

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
      {!isStatusOnly && <FormField label="Task Title" htmlFor="title" error={errors.title?.message}>
        <Input id="title" placeholder="e.g. Build dashboard page" aria-invalid={!!errors.title} {...register('title')} />
      </FormField>}
      {!isStatusOnly && <FormField label="Description" htmlFor="description" error={errors.description?.message}>
        <Textarea id="description" placeholder="Briefly describe the task..." aria-invalid={!!errors.description} {...register('description')} />
        {!defaultValues?.title && (
          <div className="mt-2">
            <Button type="button" variant="outline" size="sm" disabled={draftLoading} onClick={draftDescription}>
              {draftLoading ? 'Drafting...' : 'Draft with Gemini'}
            </Button>
            {draftError && <p role="alert" className="mt-2 text-sm text-destructive">{draftError}</p>}
          </div>
        )}
      </FormField>}
      {!isStatusOnly && <FormField label="Task image (optional)" htmlFor="image" error={imageError}>
        <Input ref={fileInputRef} id="image" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={onImageChange} />
        <p className="text-xs text-muted-foreground">JPG, PNG or WEBP, up to 5 MB.</p>
        {activePreviewUrl && (
          <div className="mt-2 space-y-2">
            <img
              src={activePreviewUrl}
              alt="Task preview"
              className="max-h-64 w-full rounded-md object-cover"
            />
            <Button type="button" variant="outline" size="sm" onClick={onRemoveImage}>
              <Trash2 className="h-4 w-4" />{imageFile ? 'Clear selected image' : 'Remove image'}
            </Button>
          </div>
        )}
      </FormField>}
      <div className="grid gap-5 sm:grid-cols-2">
        {!isStatusOnly && <FormField label="Assigned Employee" htmlFor="assignedTo" error={errors.assignedTo?.message}>
          <Select id="assignedTo" aria-invalid={!!errors.assignedTo} {...register('assignedTo')}>
            <option value="">Select employee</option>
            {employees.map((u) => <option key={u.id || u._id} value={u.id || u._id}>{u.name}</option>)}
          </Select>
        </FormField>}
        {!isStatusOnly && <FormField label="Due Date" htmlFor="dueDate" error={errors.dueDate?.message}>
          <Input id="dueDate" type="date" aria-invalid={!!errors.dueDate} {...register('dueDate')} />
        </FormField>}
        {!isStatusOnly && <FormField label="Priority" htmlFor="priority" error={errors.priority?.message}>
          <Select id="priority" aria-invalid={!!errors.priority} {...register('priority')}>
            <option value="">Select priority</option>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </Select>
        </FormField>}
        <FormField label="Task Status" htmlFor="status" error={errors.status?.message}>
          <Select id="status" aria-invalid={!!errors.status} {...register('status')}>
            <option value="">Select status</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </FormField>
      </div>
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}{submitLabel}</Button>
      </div>
    </form>
  );
}
