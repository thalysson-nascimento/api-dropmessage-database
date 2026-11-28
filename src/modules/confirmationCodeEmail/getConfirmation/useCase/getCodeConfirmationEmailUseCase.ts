import createHttpError from 'http-errors';
import { GetConfirmationCodeEmailRepository } from './getCodeConfirmationEmailRepository';
export class GetCodeConfirmationEmailUseCase {
  private repository = new GetConfirmationCodeEmailRepository();
  async execute(userId: string, codeConfirmation: number) {
    if (!Number.isInteger(codeConfirmation) || codeConfirmation < 100000 || codeConfirmation > 999999)
      throw createHttpError(400, 'Informe o código de seis dígitos recebido por e-mail');
    if (!await this.repository.confirm(userId, codeConfirmation))
      throw createHttpError(400, 'Código inválido ou expirado. Solicite um novo código.');
    return true;
  }
}
