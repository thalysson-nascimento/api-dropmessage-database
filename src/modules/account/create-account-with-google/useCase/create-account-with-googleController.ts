import { randomUUID } from "crypto";
import { Request, Response } from "express";
import Joi from "joi";
import { CreateAccountWithGoogleUseCase } from "./create-account-with-googleUseCase";

const schema = Joi.object().keys({
  token: Joi.string().required(),
  language: Joi.string().required(),
  codeLanguage: Joi.string().required(),
  countryLanguage: Joi.string().required(),
});

export class CreateAccountWithGoogleController {
  private useCase: CreateAccountWithGoogleUseCase;

  constructor() {
    this.useCase = new CreateAccountWithGoogleUseCase();
  }

  async handle(request: Request, response: Response) {
    const requestId = randomUUID();
    response.setHeader("X-Request-Id", requestId);
    try {
      const { value, error } = schema.validate(request.body);
      const forwarded = request.headers["x-forwarded-for"];

      const ip = Array.isArray(forwarded)
        ? forwarded[0]
        : forwarded?.split(",")[0] || request.socket.remoteAddress || "";

      if (error) {
        return response.status(400).json({
          message: error.details[0].message,
          code: "ERR_BADREQUEST",
          method: "post",
          statusCode: 400,
        });
      }

      const { token, language, codeLanguage, countryLanguage } = value;


      const result = await this.useCase.execute(
        token,
        language,
        codeLanguage,
        countryLanguage,
        ip,
      );

      return response.json(result);
    } catch (error: any) {
      const statusCode = error.statusCode || 500;
      const code = error.code && error.statusCode ? error.code : "ERR_GOOGLE_AUTH_INTERNAL";
      console.error("google-auth-failed", { requestId, stage: error.authStage || "request", code, statusCode });

      return response.status(statusCode).json({
        message: statusCode >= 500 ? "Login Google indisponível; tente novamente" : error.message,
        code,
        requestId,
        method: "post",
        statusCode,
      });
    }
  }
}
