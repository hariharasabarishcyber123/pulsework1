const { z } = require('zod');

const email = z.string().trim().email().transform((value) => value.toLowerCase());
const password = z.string()
  .min(8)
  .max(72)
  .regex(/[A-Z]/, 'Must contain an uppercase letter')
  .regex(/[a-z]/, 'Must contain a lowercase letter')
  .regex(/[0-9]/, 'Must contain a number')
  .regex(/[^A-Za-z0-9]/, 'Must contain a special character');

exports.registerSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email,
  password,
}).strict();

exports.loginSchema = z.object({
  email,
  password: z.string().min(1).max(72),
}).strict();
