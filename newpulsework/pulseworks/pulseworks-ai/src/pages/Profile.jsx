import { useRef, useState } from 'react';
import { Loader2, Trash2, Upload } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Avatar from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';
import { authService } from '@/services/authService';
import { getErrorMessage } from '@/services/api';

const MAX_SIZE = 5 * 1024 * 1024; // keep in sync with the backend (5 MB)
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function Profile() {
  const { user, updateUser } = useAuth();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!TYPES.includes(file.type)) return setMessage({ type: 'error', text: 'Only JPG, JPEG, PNG or WEBP images are allowed.' });
    if (file.size > MAX_SIZE) return setMessage({ type: 'error', text: 'Image is too large. Maximum size is 5 MB.' });
    setBusy('upload'); setMessage({ type: '', text: '' });
    try { updateUser(await authService.uploadProfileImage(file, user?.id || user?._id)); setMessage({ type: 'success', text: 'Profile image updated.' }); }
    catch (err) { setMessage({ type: 'error', text: getErrorMessage(err) }); }
    finally { setBusy(''); }
  };

  const onRemove = async () => {
    setBusy('delete'); setMessage({ type: '', text: '' });
    try {
      const updated = await authService.deleteProfileImage(user?.id || user?._id);
      updateUser({ ...updated, profileImage: null });
      setMessage({ type: 'success', text: 'Profile image removed.' });
    } catch (err) { setMessage({ type: 'error', text: getErrorMessage(err) }); }
    finally { setBusy(''); }
  };

  return (
    <>
      <PageHeader title="My Profile" description="Manage your account details and profile picture." />
      <Card className="max-w-2xl">
        <CardHeader><CardTitle>Profile picture</CardTitle><CardDescription>JPG, PNG or WEBP, up to 5 MB.</CardDescription></CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <Avatar user={user} className="h-24 w-24 text-2xl" />
            <div className="flex flex-wrap justify-center gap-2">
              <input ref={inputRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
              <Button onClick={() => inputRef.current?.click()} disabled={!!busy}>
                {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{user?.profileImage?.url ? 'Replace image' : 'Upload image'}
              </Button>
              {user?.profileImage?.url && (
                <Button variant="outline" onClick={onRemove} disabled={!!busy}>
                  {busy === 'delete' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Remove
                </Button>
              )}
            </div>
          </div>
          {message.text && (
            <p role="alert" className={`rounded-md p-3 text-sm ${message.type === 'error' ? 'bg-red-50 text-destructive' : 'bg-green-50 text-green-700'}`}>{message.text}</p>
          )}
          <dl className="grid gap-4 border-t pt-6 text-sm sm:grid-cols-3">
            <div><dt className="text-muted-foreground">Full name</dt><dd className="font-medium">{user?.fullName}</dd></div>
            <div><dt className="text-muted-foreground">Email</dt><dd className="break-all font-medium">{user?.email}</dd></div>
            <div><dt className="text-muted-foreground">Role</dt><dd><Badge className="capitalize">{user?.role}</Badge></dd></div>
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
