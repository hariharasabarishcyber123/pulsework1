import { z } from 'zod';

const email = z.string().trim().min(1, 'Email is required').email('Enter a valid email');
const password = z.string().min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[0-9]/, 'Add a number')
  .regex(/[^A-Za-z0-9]/, 'Add a special character');

export const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required') });
export const registerSchema = z
  .object({ fullName: z.string().trim().min(2, 'Full name is required'), email, password, confirmPassword: z.string().min(1, 'Please confirm your password') })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });
