import { Loader2, AlertCircle, Inbox } from 'lucide-react';
import { Button } from './ui/button';

export const Loading = ({ text = 'Loading...' }) => (
  <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />{text}</div>
);
export const ErrorState = ({ message, onRetry }) => (
  <div className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 py-10 text-center text-red-700">
    <AlertCircle className="h-8 w-8" /><p className="font-medium">{message}</p>
    {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
  </div>
);
export const EmptyState = ({ text = 'Nothing here yet.', children }) => (
  <div className="flex flex-col items-center gap-3 py-14 text-center text-muted-foreground"><Inbox className="h-8 w-8" /><p>{text}</p>{children}</div>
);
