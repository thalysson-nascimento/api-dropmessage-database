import { birthDateISO } from './birthDate';
import createHttpError from 'http-errors';

export function assertProfileIdentity(
  user: {name: string; About?: {dateOfBirth: string; gender: string} | null; datingProfile?: {published: boolean} | null},
  draft: {name: string; dateOfBirth: string; gender: string}
) {
  if (draft.name !== user.name)
    throw createHttpError(422, 'O nome não pode ser alterado após o cadastro', {code:'PROFILE_NAME_LOCKED'});
  if (user.datingProfile?.published && (
    draft.dateOfBirth !== birthDateISO(user.About?.dateOfBirth || '') || draft.gender !== (user.About?.gender || '')
  )) throw createHttpError(422, 'Data de nascimento e identidade não podem ser alteradas após o cadastro', {code:'PROFILE_IDENTITY_LOCKED'});
}
