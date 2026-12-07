import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs) => twMerge(clsx(inputs));

export const STATUSES = ['Pending', 'In Progress', 'Completed'];
export const PRIORITIES = ['Low', 'Medium', 'High'];
export const STATUS_VARIANT = { Pending: 'warning', 'In Progress': 'default', Completed: 'success' };
export const PRIORITY_VARIANT = { Low: 'secondary', Medium: 'warning', High: 'danger' };
export const formatDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
