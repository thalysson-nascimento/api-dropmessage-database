import { DATING_LEGACY_INTERESTS } from './datingCatalog';
import { Prisma } from '@prisma/client';
import { prismaCliente as db } from '../../database/prismaCliente';
import { getImageUrl } from '../../service/cloudinary.service';
import { ageFromBirth, distanceKm } from './datingProfileContract';
export const profileInclude = Prisma.validator<Prisma.UserInclude>()({
  datingProfile: true,
  profilePhotos: {
    where: { attached: true },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  },
  avatar: true,
  About: true,
  UserDescription: true,
  UserLocation: true,
  hobbies: { include: { hobby: true } },
});
export type ProfileUser = Prisma.UserGetPayload<{
  include: typeof profileInclude;
}>;
export function serializeProfile(
  user: ProfileUser,
  viewer: ProfileUser | null,
  own = false
) {
  const p = user.datingProfile;
  const birth = user.About?.dateOfBirth || '';
  const parts = birth.split('/');
  const iso =
    parts.length === 3 ? [parts[2], parts[1], parts[0]].join('-') : birth;
  return {
    id: user.userHashPublic,
    name: user.name,
    bio: user.UserDescription?.description || '',
    ...(own ? { dateOfBirth: iso } : {}),
    age: ageFromBirth(iso),
    heightCm: p?.heightCm ?? null,
    gender: user.About?.gender || '',
    lookingFor: user.About?.interests || '',
    relationshipGoal: p?.relationshipGoal || '',
    relationshipGoals: p?.relationshipGoals?.length ? p.relationshipGoals : (p?.relationshipGoal ? [p.relationshipGoal] : []),
    interests: [...new Set(user.hobbies.map(h => h.hobby.key.startsWith('dating:') ? h.hobby.key.slice(7) : DATING_LEGACY_INTERESTS[h.hobby.key]).filter((id): id is string => !!id))],
    answers: Array.isArray(p?.answers) ? p!.answers : [],
    photos: user.profilePhotos.map((photo) => ({
      id: photo.id,
      url: getImageUrl(photo.image, photo.version ?? undefined),
      thumbnailUrl: photo.thumbnail
        ? getImageUrl(photo.thumbnail, photo.thumbnailVersion ?? undefined)
        : null,
    })),
    city: user.UserLocation?.city ?? null,
    countryCode: user.UserLocation?.countryCode ?? null,
    distanceKm: distanceKm(viewer?.datingProfile ?? null, p),
    published: p?.published ?? false,
    legacy: p?.legacy ?? false,
  };
}
export class DatingProfileRepository {
  own(id: string) {
    return db.user.findFirst({
      where: { id, isDeactivated: false },
      // The owner can resume already uploaded draft photos after closing the editor.
      // Public queries continue to select attached photos only.
      include: { ...profileInclude, profilePhotos: { orderBy: [{ attached: 'desc' }, { position: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] } },
    });
  }
  target(hash: string) {
    return db.user.findFirst({
      where: {
        userHashPublic: hash,
        isDeactivated: false,
        verificationTokenEmail: true,
        datingProfile: { published: true },
      },
      include: profileInclude,
    });
  }
}
