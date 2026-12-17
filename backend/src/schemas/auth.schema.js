import { z } from 'zod';

const MAX_BCRYPT_BYTES = 72;

const passwordSchema = z
  .string({
    required_error: 'Password is required.',
    invalid_type_error: 'Password must be a string.',
  })
  .min(8, 'Password must be at least 8 characters.')
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') <= MAX_BCRYPT_BYTES,
    'Password must not exceed 72 UTF-8 bytes.'
  );

export const registerSchema = z
  .object({
    name: z
      .string({
        required_error: 'Name is required.',
        invalid_type_error: 'Name must be a string.',
      })
      .trim()
      .min(1, 'Name is required.')
      .max(100, 'Name must be at most 100 characters.'),
    email: z
      .string({
        required_error: 'Email is required.',
        invalid_type_error: 'Email must be a string.',
      })
      .trim()
      .toLowerCase()
      .email('Invalid email address.')
      .max(254, 'Email must be at most 254 characters.'),
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string({
        required_error: 'Email is required.',
        invalid_type_error: 'Email must be a string.',
      })
      .trim()
      .toLowerCase()
      .email('Invalid email address.')
      .max(254, 'Email must be at most 254 characters.'),
    password: z
      .string({
        required_error: 'Password is required.',
        invalid_type_error: 'Password must be a string.',
      })
      .min(1, 'Password is required.')
      .refine(
        (val) => Buffer.byteLength(val, 'utf8') <= MAX_BCRYPT_BYTES,
        'Password must not exceed 72 UTF-8 bytes.'
      ),
  })
  .strict();

export const googleAuthSchema = z
  .object({
    credential: z
      .string({
        required_error: 'Google credential is required.',
        invalid_type_error: 'Google credential must be a string.',
      })
      .trim()
      .min(1, 'Google credential is required.')
      .max(8192, 'Google credential is too long.'),
  })
  .strict();
