type ResponseError = {code?: string; status?: number; statusCode?: number; message?: string};
export function httpErrorResponse(error: unknown) {
  const value = (error || {}) as ResponseError;
  if (value.code === 'P2021' || value.code === 'P2022') return {status: 503, body: {
    code: 'DATABASE_SCHEMA_OUTDATED', message: 'Serviço temporariamente indisponível. Tente novamente em instantes.',
  }};
  const candidate = value.status || value.statusCode || 500;
  const status = Number.isInteger(candidate) && candidate >= 400 && candidate <= 599 ? candidate : 500;
  if (status >= 500) return {status, body: {code: 'INTERNAL_SERVER_ERROR', message: 'Serviço temporariamente indisponível. Tente novamente em instantes.'}};
  return {status, body: {message: value.message || 'Não foi possível concluir a solicitação.', ...(value.code ? {code: value.code} : {})}};
}
