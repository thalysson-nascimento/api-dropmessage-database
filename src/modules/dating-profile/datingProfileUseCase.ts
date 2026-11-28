import { assertProfileIdentity } from './profileIdentity';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import createHttpError from 'http-errors';
import { prismaCliente as db } from '../../database/prismaCliente';
import { client as redis } from '../../lib/redis';
import { UserDataEnum } from '../../enums/user-data.enum';
import { getImageUrl } from '../../service/cloudinary.service';
import { CreateNotificationUseCase } from '../notification/create-notification/useCase/createNotificationUseCase';
import { queueMediaCleanup } from '../media-upload/mediaDomainPublisher';
import {
  DatingProfileRepository,
  profileInclude,
  serializeProfile,
} from './datingProfileRepository';
import {
  decodeCursor,
  encodeCursor,
  locationSchema,
  profileDraftSchema,
  storageInterestKey,
} from './datingProfileContract';
const unavailable = () => createHttpError(404, 'Perfil indisponível');
export class DatingProfileUseCase {
  private repository = new DatingProfileRepository();
  private notifications = new CreateNotificationUseCase();
  async own(id: string) {
    const user = await this.repository.own(id);
    if (!user) throw unavailable();
    return serializeProfile(user, user, true);
  }
  async detail(id: string, hash: string) {
    const [viewer, user] = await Promise.all([
      this.repository.own(id),
      this.repository.target(hash),
    ]);
    if (!viewer || !user) throw unavailable();
    const like = await db.likeUser.findUnique({where: {actorId_targetUserId: {actorId: id, targetUserId: user.id}}});
    return {...serializeProfile(user, viewer), viewerHasLiked: !!like};
  }
  async save(id: string, body: unknown) {
    const parsed = profileDraftSchema.safeParse(body);
    if (!parsed.success)
      throw createHttpError(
        422,
        parsed.error.issues.map((i) => i.message).join('; ')
      );
    const p = parsed.data;
    await db.$transaction(
      async (tx) => {
        await tx.$queryRawUnsafe(
          'SELECT id FROM "user" WHERE id = $1 FOR UPDATE',
          id
        );
        const user = await tx.user.findFirst({
          where: { id, isDeactivated: false },
          select: { id: true, name: true, verificationTokenEmail: true, About: {select: {dateOfBirth: true, gender: true}}, datingProfile: {select: {published: true}} },
        });
        if (!user) throw unavailable();
        assertProfileIdentity(user, p);
        if (p.publish && !user.verificationTokenEmail)
          throw createHttpError(403, 'Confirme seu e-mail antes de publicar');
        const photos = await tx.profilePhoto.findMany({
          where: { id: { in: p.photoIds }, userId: id },
        });
        if (photos.length !== p.photoIds.length)
          throw createHttpError(
            422,
            'Uma das fotos não pertence a este perfil ou foi removida'
          );
        await tx.userDescription.upsert({
          where: { userId: id },
          create: { userId: id, description: p.bio },
          update: { description: p.bio },
        });
        await tx.aboutMe.upsert({
          where: { userId: id },
          create: {
            userId: id,
            dateOfBirth: p.dateOfBirth,
            gender: p.gender,
            interests: p.lookingFor,
          },
          update: {
            dateOfBirth: p.dateOfBirth,
            gender: p.gender,
            interests: p.lookingFor,
          },
        });
        const current = await tx.datingProfile.findUnique({
          where: { userId: id },
        });
        const staysPublished = current?.published ?? false;
        // Saving progress never turns an existing visible profile off.
        const published = p.publish || staysPublished;
        if (published && !current?.legacy && p.photoIds.length < 3)
          throw createHttpError(
            422,
            'Mantenha pelo menos três fotos no perfil publicado'
          );
        await tx.datingProfile.upsert({
          where: { userId: id },
          create: {
            userId: id,
            heightCm: p.heightCm,
            relationshipGoal: p.relationshipGoal,
            relationshipGoals: p.relationshipGoals,
            answers: p.answers,
            published,
          },
          update: {
            heightCm: p.heightCm,
            relationshipGoal: p.relationshipGoal,
            relationshipGoals: p.relationshipGoals,
            answers: p.answers,
            published,
            ...(p.publish ? { legacy: false } : {}),
          },
        });
        await tx.profilePhoto.updateMany({
          where: { userId: id },
          data: { attached: false },
        });
        for (let position = 0; position < p.photoIds.length; position++)
          await tx.profilePhoto.update({
            where: { id: p.photoIds[position] },
            data: { attached: true, position },
          });
        const hobbyRows = await tx.hobby.findMany({
          where: { key: { in: p.interests.map(storageInterestKey) } },
        });
        if (hobbyRows.length !== p.interests.length)
          throw createHttpError(
            503,
            'Catálogo de interesses ainda não foi atualizado'
          );
        await tx.userHobby.deleteMany({ where: { userId: id } });
        if (hobbyRows.length)
          await tx.userHobby.createMany({
            data: hobbyRows.map((h) => ({ userId: id, hobbyId: h.id })),
          });
        const main = photos.find((photo) => photo.id === p.photoIds[0]);
        if (main) {
          await tx.avatarCloudinary.upsert({
            where: { userId: id },
            create: {
              userId: id,
              image: main.image,
              thumbnail: main.thumbnail,
              version: main.version,
              thumbnailVersion: main.thumbnailVersion,
              fileName: main.fileName,
              format: main.format,
              optimizedSize: main.bytes,
            },
            update: {
              image: main.image,
              thumbnail: main.thumbnail,
              version: main.version,
              thumbnailVersion: main.thumbnailVersion,
              fileName: main.fileName,
              format: main.format,
              optimizedSize: main.bytes,
            },
          });
          await tx.user.update({
            where: { id },
            data: { isUploadAvatar: true },
          });
        }
      },
      { timeout: 20000 }
    );
    return this.own(id);
  }
  async location(id: string, body: unknown) {
    const p = locationSchema.safeParse(body);
    if (!p.success) throw createHttpError(422, 'Localização inválida');
    if (!(await this.repository.own(id))) throw unavailable();
    await db.datingProfile.upsert({
      where: { userId: id },
      create: { userId: id, ...p.data },
      update: p.data,
    });
  }
  async list(id: string, cursor: unknown, liked = false) {
    const viewer = await this.repository.own(id);
    if (!viewer) throw unavailable();
    let after;
    try {
      after = decodeCursor(cursor);
    } catch {
      throw createHttpError(400, 'Cursor inválido');
    }
    const eligible: Prisma.UserWhereInput = {
      id: { not: id },
      isDeactivated: false,
      verificationTokenEmail: true,
      datingProfile: { published: true },
      profilePhotos: { some: { attached: true } },
    };
    const preference = viewer.About?.interests;
    if (!liked && (preference === 'male' || preference === 'female'))
      eligible.About = { gender: preference };
    if (liked) eligible.likedByUsers = { some: { actorId: id } };
    else {
      eligible.likedByUsers = { none: { actorId: id } };
      eligible.passedByProfiles = { none: { userId: id } };
    }
    const where: Prisma.UserWhereInput = {
      AND: [
        eligible,
        ...(after
          ? [
              {
                OR: [
                  { createdAt: { lt: after.createdAt } },
                  { createdAt: after.createdAt, id: { lt: after.id } },
                ],
              },
            ]
          : []),
      ],
    };
    const users = await db.user.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 21,
      include: profileInclude,
    });
    const page = users.slice(0, 20);
    return {
      items: page.map((u) => ({...serializeProfile(u, viewer), viewerHasLiked: liked})),
      nextCursor:
        users.length > 20 ? encodeCursor(page[page.length - 1]) : null,
    };
  }
  async decide(id: string, hash: string, body: unknown) {
    const action = z
      .object({ action: z.enum(['like', 'pass']) })
      .strict()
      .safeParse(body);
    if (!action.success) throw createHttpError(422, 'Ação inválida');
    const target = await this.repository.target(hash);
    if (!target || target.id === id) throw unavailable();
    const result = await db.$transaction(
      async (tx) => {
        await tx.$queryRawUnsafe(
          'SELECT id FROM "user" WHERE id IN ($1,$2) ORDER BY id FOR UPDATE',
          id,
          target.id
        );
        const available = await tx.user.count({
          where: {
            id: { in: [id, target.id] },
            isDeactivated: false,
            verificationTokenEmail: true,
          },
        });
        if (available !== 2) throw unavailable();
        if (action.data.action === 'pass') {
          await tx.profilePass.upsert({
            where: {
              userId_targetUserId: { userId: id, targetUserId: target.id },
            },
            create: { userId: id, targetUserId: target.id },
            update: {},
          });
          return {
            liked: false,
            matchId: null,
            notificationIds: [] as string[],
            reward: null,
          };
        }
        const existing = await tx.likeUser.findUnique({
          where: {
            actorId_targetUserId: { actorId: id, targetUserId: target.id },
          },
        });
        if (existing) {
          const activeMatch = await tx.match.findFirst({
            where: {
              unMatch: false,
              OR: [
                { initiatorId: id, recipientId: target.id },
                { initiatorId: target.id, recipientId: id },
              ],
            },
          });
          return {
            liked: true,
            matchId: activeMatch?.id ?? null,
            notificationIds: [] as string[],
            reward: null,
          };
        }
        const premium = await tx.stripeSignature.findFirst({
          where: { userId: id, status: { in: ['active', 'trialing'] } },
        });
        let reward = null;
        if (!premium) {
          const now = new Date();
          let state = await tx.rewardTracking.findUnique({
            where: { userId: id },
          });
          if (!state || !state.cycleExpiresAt || state.cycleExpiresAt <= now)
            state = await tx.rewardTracking.upsert({
              where: { userId: id },
              create: {
                userId: id,
                totalLikes: UserDataEnum.FREE_LIKE_LIMIT_POST_MESSAGE,
                cycleExpiresAt: new Date(
                  now.getTime() + UserDataEnum.EXPIRATION_TIME * 1000
                ),
              },
              update: {
                totalLikes: UserDataEnum.FREE_LIKE_LIMIT_POST_MESSAGE,
                rewardLikesAvailable: 0,
                rewardWatchCount: 0,
                limitReached: false,
                mustWatchVideoReword: false,
                cycleExpiresAt: new Date(
                  now.getTime() + UserDataEnum.EXPIRATION_TIME * 1000
                ),
              },
            });
          if (state.totalLikes <= 0 && state.rewardLikesAvailable <= 0)
            throw createHttpError(
              429,
              'Suas curtidas terminaram por enquanto',
              {
                code: 'LIKE_LIMIT',
              }
            );
          reward = await tx.rewardTracking.update({
            where: { userId: id },
            data:
              state.totalLikes > 0
                ? { totalLikes: { decrement: 1 } }
                : { rewardLikesAvailable: { decrement: 1 } },
          });
        }
        await tx.likeUser.create({
          data: { actorId: id, targetUserId: target.id },
        });
        await tx.profilePass.deleteMany({
          where: { userId: id, targetUserId: target.id },
        });
        const notice = await tx.notification.create({
          data: {
            actorId: id,
            notifiedUserId: target.id,
            type: 'LIKE',
            profileTargetId: target.id,
          },
        });
        const notificationIds = [notice.id];
        const reciprocal = await tx.likeUser.findUnique({
          where: {
            actorId_targetUserId: { actorId: target.id, targetUserId: id },
          },
        });
        let matchId: string | null = null;
        if (reciprocal) {
          const [initiatorId, recipientId] = [id, target.id].sort();
          const found = await tx.match.findFirst({
            where: {
              OR: [
                { initiatorId: id, recipientId: target.id },
                { initiatorId: target.id, recipientId: id },
              ],
            },
          });
          if (found && !found.unMatch) matchId = found.id;
          else if (!found) {
            const match = await tx.match.create({
              data: { initiatorId, recipientId },
            });
            matchId = match.id;
            for (const [actorId, notifiedUserId] of [
              [id, target.id],
              [target.id, id],
            ]) {
              const n = await tx.notification.create({
                data: {
                  actorId,
                  notifiedUserId,
                  type: 'MATCH',
                  matchId,
                  profileTargetId: notifiedUserId,
                },
              });
              notificationIds.push(n.id);
            }
          }
        }
        return { liked: true, matchId, notificationIds, reward };
      },
      { timeout: 20000 }
    );
    for (const n of result.notificationIds) {
      const notice = await db.notification.findUnique({ where: { id: n } });
      if (notice) await this.notifications.notifyRecipient(notice);
    }
    if (result.reward) {
      const r = result.reward;
      await Promise.all([
        redis.set('countLikePostMessage:' + id, String(r.totalLikes)),
        redis.set('rewardLikesAvailable:' + id, String(r.rewardLikesAvailable)),
        redis.set('cycleExpiresAt:' + id, r.cycleExpiresAt!.toISOString()),
      ]).catch(() => {});
    }
    return { liked: result.liked, matchId: result.matchId };
  }
  async comment(id: string, hash: string, body: unknown) {
    const p = z
      .object({ content: z.string().trim().min(1).max(340) })
      .strict()
      .safeParse(body);
    if (!p.success)
      throw createHttpError(422, 'Escreva um recado de até 340 caracteres');
    const target = await this.repository.target(hash);
    if (!target || target.id === id) throw unavailable();
    const notice = await db.$transaction(
      async (tx) => {
        await tx.profileNote.create({
          data: {
            userId: id,
            targetUserId: target.id,
            content: p.data.content,
          },
        });
        return tx.notification.create({
          data: {
            actorId: id,
            notifiedUserId: target.id,
            type: 'COMMENT',
            profileTargetId: target.id,
            commentText: p.data.content,
          },
        });
      },
      { timeout: 20000 }
    );
    await this.notifications.notifyRecipient(notice);
  }
  async removePhoto(userId: string, id: string) {
    await db.$transaction(
      async (tx) => {
        await tx.$queryRawUnsafe(
          'SELECT id FROM "user" WHERE id=$1 FOR UPDATE',
          userId
        );
        const photo = await tx.profilePhoto.findFirst({
          where: { id, userId },
        });
        if (!photo) throw createHttpError(404, 'Foto não encontrada');
        const profile = await tx.datingProfile.findUnique({
          where: { userId },
        });
        const count = await tx.profilePhoto.count({
          where: { userId, attached: true },
        });
        if (
          profile?.published &&
          photo.attached &&
          count <= (profile.legacy ? 1 : 3)
        )
          throw createHttpError(
            422,
            'Adicione outra foto antes de remover esta'
          );
        const avatar = await tx.avatarCloudinary.findUnique({
          where: { userId },
        });
        if (avatar?.image === photo.image)
          throw createHttpError(
            422,
            'Defina outra foto principal antes de remover esta'
          );
        await tx.profilePhoto.delete({ where: { id } });
        await queueMediaCleanup(tx, photo.image);
        if (photo.thumbnail) await queueMediaCleanup(tx, photo.thumbnail);
      },
      { timeout: 20000 }
    );
  }
  async unread(id: string) {
    const user = await db.user.findFirst({
      where: { id, isDeactivated: false },
      select: { globalChatReadAt: true },
    });
    if (!user) throw unavailable();
    const count = await db.globalChatMessage.count({
      where: {
        userId: { not: id },
        deletedAt: null,
        createdAt: { gt: user.globalChatReadAt },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });
    return { count, hasUnread: count > 0 };
  }
  async read(id: string) {
    const now = new Date();
    await db.user.updateMany({
      where: { id, isDeactivated: false, globalChatReadAt: { lt: now } },
      data: { globalChatReadAt: now },
    });
    return this.unread(id);
  }
}
