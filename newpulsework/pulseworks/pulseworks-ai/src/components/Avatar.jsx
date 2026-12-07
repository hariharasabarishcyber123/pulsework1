import { cn } from '@/lib/utils';

// Profile picture, falls back to the user's initials
export default function Avatar({ user, className }) {
  const initials = (user?.fullName || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return user?.profileImage?.url
    ? <img src={user.profileImage.url} alt={user.fullName} className={cn('rounded-full object-cover', className)} />
    : <span className={cn('flex items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary', className)}>{initials}</span>;
}
