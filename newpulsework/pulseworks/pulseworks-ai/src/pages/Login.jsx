import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import AuthShell from '@/components/AuthShell';
import FormField from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { loginSchema } from '@/schemas/authSchema';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/api';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (data) => {
    setServerError('');
    try { await login(data); navigate(location.state?.from?.pathname || '/dashboard', { replace: true }); }
    catch (e) { setServerError(getErrorMessage(e)); }
  };

  return (
    <AuthShell title="Welcome back" description="Login to your PulseWorks-AI account"
      footer={<>Don't have an account?&nbsp;<Link to="/register" className="font-medium text-primary hover:underline">Register</Link></>}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" placeholder="you@company.com" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
        </FormField>
        <FormField label="Password" htmlFor="password" error={errors.password?.message}>
          <Input id="password" type="password" placeholder="••••••••" autoComplete="current-password" aria-invalid={!!errors.password} {...register('password')} />
        </FormField>
        <div className="text-right"><a href="#" onClick={(e) => e.preventDefault()} className="text-sm text-primary hover:underline">Forgot password?</a></div>
        {serverError && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">{serverError}</p>}
        <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}Login</Button>
      </form>
    </AuthShell>
  );
}
