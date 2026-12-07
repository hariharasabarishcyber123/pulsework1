import * as React from 'react';
import { cn } from '@/lib/utils';

// Native <select> styled like shadcn - works directly with react-hook-form register()
const Select = React.forwardRef(({ className, children, ...props }, ref) => (
  <select ref={ref}
    className={cn('flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive', className)}
    {...props}>
    {children}
  </select>
));
Select.displayName = 'Select';
export { Select };
