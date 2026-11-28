import { DeleteAccountRepository } from "./deleteAccountRepository";

export class DeleteAccountUseCase {
  private repository: DeleteAccountRepository;
  constructor() {
    this.repository = new DeleteAccountRepository();
  }

  async execute(userId: string) {
    const existUser = await this.repository.findUserById(userId);

    if (!existUser) {
      return { deleted: true }; // Safe retry after an already committed deletion.
    }

    return this.repository.deleteAccountByUserId(userId);
  }
}
