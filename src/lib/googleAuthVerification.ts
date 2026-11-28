import { OAuth2Client } from "google-auth-library";
import createHttpError from "http-errors";

const googleClient = new OAuth2Client();
export async function verifyGoogleIdToken(idToken: string) {
  const audience = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!audience) throw createHttpError(503, "Login Google não configurado", { code: "ERR_GOOGLE_CONFIG" });
  if (typeof idToken !== "string" || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken))
    throw createHttpError(401, "Token de identidade Google inválido", { code: "ERR_GOOGLE_ID_TOKEN_INVALID" });
  try {
    return await googleClient.verifyIdToken({ idToken, audience });
  } catch (error: any) {
    const networkCodes = ["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN"];
    if (networkCodes.includes(error.code) || error.response || error.name === "GaxiosError")
      throw createHttpError(503, "Não foi possível verificar o Google; tente novamente", { code: "ERR_GOOGLE_VERIFICATION_UNAVAILABLE" });
    const detail = String(error.message || "");
    if (/recipient|audience/i.test(detail))
      throw createHttpError(401, "Token Google emitido para outro Client ID", { code: "ERR_GOOGLE_AUDIENCE" });
    if (/expired|too late/i.test(detail))
      throw createHttpError(401, "Token Google expirado; faça login novamente", { code: "ERR_GOOGLE_TOKEN_EXPIRED" });
    throw createHttpError(401, "Token de identidade Google inválido", { code: "ERR_GOOGLE_ID_TOKEN_INVALID" });
  }
}
