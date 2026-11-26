import { z } from 'zod';

/** Brand details form - mirrors the backend's BrandCreate/BrandUpdate validation. */
export const brandSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(100, 'At most 100 characters'),
  industry: z.string().trim().max(100, 'At most 100 characters'),
  website: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || /^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(v), 'Enter a web address like example.com'),
});
export type BrandForm = z.infer<typeof brandSchema>;
