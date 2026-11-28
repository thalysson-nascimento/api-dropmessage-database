import { z } from 'zod';
import { DATING_INTERESTS, DATING_PROMPTS, DATING_LEGACY_INTERESTS } from './datingCatalog';
const interestIds = new Set<string>(DATING_INTERESTS.map((i) => i.id));
const promptIds = new Set<string>(DATING_PROMPTS.map((i) => i.id));
export function ageFromBirth(value: string, now = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  )
    return null;
  let age = now.getUTCFullYear() - y;
  if (
    now.getUTCMonth() < m - 1 ||
    (now.getUTCMonth() === m - 1 && now.getUTCDate() < d)
  )
    age--;
  return age >= 18 && age <= 120 ? age : null;
}
const relationshipGoalSchema = z.enum(['friendship', 'dating', 'casual', 'chat', 'serious', 'marriage', 'open']);
export const profileDraftSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    bio: z.string().trim().max(160),
    dateOfBirth: z
      .string()
      .refine(
        (s) => s === '' || ageFromBirth(s) !== null,
        'Informe uma data válida e idade mínima de 18 anos'
      ),
    heightCm: z.number().int().min(100).max(250).nullable(),
    gender: z.enum(['male', 'female', 'notBinary', '']),
    lookingFor: z.enum(['male', 'female', 'both', '']),
    relationshipGoal: z.union([relationshipGoalSchema, z.literal('')]),
    relationshipGoals: z.array(relationshipGoalSchema).max(3)
      .refine((values) => new Set(values).size === values.length, 'Escolha opções diferentes')
      .optional(),
    interests: z
      .array(z.string().refine((id) => interestIds.has(id)))
      .max(20)
      .refine((a) => new Set(a).size === a.length),
    answers: z
      .array(
        z
          .object({
            promptId: z.string().refine((id) => promptIds.has(id)),
            answer: z.string().trim().min(1).max(340),
          })
          .strict()
      )
      .max(4)
      .refine((a) => new Set(a.map((x) => x.promptId)).size === a.length),
    photoIds: z
      .array(z.string().min(1).max(100))
      .max(6)
      .refine((a) => new Set(a).size === a.length),
    publish: z.boolean(),
  })
  .strict()
  .transform((p) => {
    const relationshipGoals = p.relationshipGoals ?? (p.relationshipGoal ? [p.relationshipGoal] : []);
    return { ...p, relationshipGoals, relationshipGoal: relationshipGoals[0] || '' };
  })
  .superRefine((p, ctx) => {
    if (
      p.publish &&
      (!p.bio ||
        !p.dateOfBirth ||
        !p.gender ||
        !p.lookingFor ||
        !p.relationshipGoal ||
        !p.heightCm ||
        p.photoIds.length < 3)
    )
      ctx.addIssue({
        code: 'custom',
        message:
          'Complete os dados e adicione pelo menos três fotos para publicar o perfil',
      });
  });
export const locationSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .strict();
export function distanceKm(
  a: { latitude: number | null; longitude: number | null } | null,
  b: { latitude: number | null; longitude: number | null } | null
) {
  if (
    a?.latitude == null ||
    a.longitude == null ||
    b?.latitude == null ||
    b.longitude == null
  )
    return null;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dlat = rad(b.latitude - a.latitude),
    dlon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(dlon / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h))));
}
export function encodeCursor(user: { id: string; createdAt: Date }) {
  return Buffer.from(
    JSON.stringify({ id: user.id, date: user.createdAt.toISOString() })
  ).toString('base64url');
}
export function decodeCursor(value: unknown) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || value.length > 400)
    throw new Error('INVALID_CURSOR');
  try {
    const p = z
      .object({ id: z.string().uuid(), date: z.string().datetime() })
      .strict()
      .parse(JSON.parse(Buffer.from(value, 'base64url').toString()));
    return { id: p.id, createdAt: new Date(p.date) };
  } catch {
    throw new Error('INVALID_CURSOR');
  }
}

export function storageInterestKey(id: string): string { return Object.keys(DATING_LEGACY_INTERESTS).find(key => DATING_LEGACY_INTERESTS[key] === id) ?? 'dating:' + id; }
