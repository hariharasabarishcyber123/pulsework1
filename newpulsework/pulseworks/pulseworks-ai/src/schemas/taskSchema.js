import { z } from 'zod';

const status = z.enum(['Pending', 'In Progress', 'Completed'], { errorMap: () => ({ message: 'Please select a status' }) });
const baseTaskFields = {
  title: z.string().trim().min(1, 'Task title is required').min(3, 'Title must be at least 3 characters').max(120, 'Title is too long'),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(1000, 'Max 1000 characters'),
  assignedTo: z.string().optional(),
  priority: z.enum(['Low', 'Medium', 'High'], { errorMap: () => ({ message: 'Please select a priority' }) }),
  dueDate: z.string().min(1, 'Due date is required').refine((v) => !Number.isNaN(Date.parse(v)), 'Enter a valid date'),
  status,
};

export const taskSchema = z.object({
  ...baseTaskFields,
  dueDate: baseTaskFields.dueDate.refine((v) => v >= new Date().toISOString().slice(0, 10), 'Due date cannot be in the past'),
});

export const editTaskSchema = z.object(baseTaskFields);

export const statusOnlySchema = z.object({ status });
