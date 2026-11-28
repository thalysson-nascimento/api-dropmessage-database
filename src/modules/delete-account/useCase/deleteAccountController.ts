import { Request, Response, NextFunction } from "express";
import { DeleteAccountUseCase } from "./deleteAccountUseCase";

export class DeleteAccountController {
  private useCase: DeleteAccountUseCase;

  constructor() {
    this.useCase = new DeleteAccountUseCase();
  }

  async handle(request: Request, response: Response, next: NextFunction) {
    const userId = request.id_client;

    try {
      const result = await this.useCase.execute(userId);

      return response.json(result);
    } catch (error) {
      return next(error);
    }
  }
}
