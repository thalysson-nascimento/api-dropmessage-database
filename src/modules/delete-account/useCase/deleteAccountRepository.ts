import { prismaCliente as prisma } from "../../../database/prismaCliente";
import { queueMediaCleanup } from "../../media-upload/mediaDomainPublisher";



export class DeleteAccountRepository {
  async deleteAccountByUserId(userId: string) {
    return await prisma.$transaction(async tx => {
      const photos = await tx.profilePhoto.findMany({ where: { userId } });
      for (const photo of photos) {
        await queueMediaCleanup(tx, photo.image, 'image', 'authenticated', false);
        if (photo.thumbnail) await queueMediaCleanup(tx, photo.thumbnail, 'image', 'authenticated', false);
      }
      const sessions = await tx.directUploadSession.findMany({ where: { userId, purpose: { startsWith: "MEDIA:" } }, include: { assets: true } });
      for (const session of sessions) for (const asset of session.assets) await queueMediaCleanup(tx, asset.publicId, "image", "authenticated", false);
      const avatar = await tx.avatarCloudinary.findUnique({ where: { userId } });
      if (avatar) { await queueMediaCleanup(tx, avatar.image, "image", "authenticated", false); if (avatar.thumbnail) await queueMediaCleanup(tx, avatar.thumbnail, "image", "authenticated", false); }
      // These legacy relations use RESTRICT rather than ON DELETE CASCADE.
      // Reports also reference matches removed by the account's cascade.
      await tx.reportProblem.deleteMany({ where: { OR: [
        { userId }, { match: { OR: [{ initiatorId: userId }, { recipientId: userId }] } },
      ] } });
      await tx.likeUser.deleteMany({ where: { OR: [{ actorId: userId }, { targetUserId: userId }] } });
      await tx.userHobby.deleteMany({ where: { userId } });
      await tx.aIConversation.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
      return { deleted: true };

    }, { timeout: 30000 });
  }

  async findUserById(userId: string) {
    return await prisma.user.findUnique({
      where: { id: userId },
    });
  }
}
