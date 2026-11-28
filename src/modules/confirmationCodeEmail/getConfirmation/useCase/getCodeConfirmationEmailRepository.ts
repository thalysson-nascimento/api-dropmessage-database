import { prismaCliente as prisma } from "../../../../database/prismaCliente";

export class GetConfirmationCodeEmailRepository {
  async confirm(userId: string, codeConfirmation: number) {
    return prisma.$transaction(async (tx) => {
      const consumed = await tx.codeConfirmationEmail.deleteMany({where: {
        userId, codeConfirmation, updatedAt: {gte: new Date(Date.now() - 15 * 60 * 1000)},
      }});
      if (consumed.count !== 1) return false;
      await tx.user.update({where: {id: userId}, data: {verificationTokenEmail: true}});
      return true;
    });
  }
}
