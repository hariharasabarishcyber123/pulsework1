import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import AuthShell from '@/components/AuthShell';
import FormField from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { registerSchema } from '@/schemas/authSchema';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/api';

export default function Register() {
  const { register: signUp } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(registerSchema), defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' } });
  const password = watch('password', '');
  const strength = [password.length >= 8, /[A-Z]/.test(password), /[a-z]/.test(password), /[0-9]/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;

  const onSubmit = async ({ confirmPassword, ...data }) => {
    setServerError('');
    try { await signUp(data); navigate('/dashboard', { replace: true }); }
    catch (e) { setServerError(getErrorMessage(e)); }
  };

  return (
    <AuthShell title="Create your account" description="Join PulseWorks-AI in less than a minute"
      footer={<>Already have an account?&nbsp;<Link to="/login" className="font-medium text-primary hover:underline">Login</Link></>}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField label="Full Name" htmlFor="fullName" error={errors.fullName?.message}><Input id="fullName" placeholder="Jane Doe" aria-invalid={!!errors.fullName} {...register('fullName')} /></FormField>
        <FormField label="Email" htmlFor="email" error={errors.email?.message}><Input id="email" type="email" placeholder="you@company.com" aria-invalid={!!errors.email} {...register('email')} /></FormField>
        <FormField label="Password" htmlFor="password" error={errors.password?.message}><Input id="password" type="password" placeholder="Min. 8 characters" aria-invalid={!!errors.password} {...register('password')} /></FormField>
        <div aria-label={`Password strength ${strength} of 5`} className="flex gap-1">{[1,2,3,4,5].map((level) => <span key={level} className={`h-1.5 flex-1 rounded ${level <= strength ? 'bg-primary' : 'bg-muted'}`} />)}</div>
        <FormField label="Confirm Password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}><Input id="confirmPassword" type="password" placeholder="Repeat password" aria-invalid={!!errors.confirmPassword} {...register('confirmPassword')} /></FormField>
        {serverError && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">{serverError}</p>}
        <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}Create Account</Button>
      </form>
    </AuthShell>
  );
}
