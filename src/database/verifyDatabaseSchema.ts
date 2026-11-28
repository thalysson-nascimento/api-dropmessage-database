import { Prisma } from '@prisma/client';
import { prismaCliente } from './prismaCliente';

type Column = {table_name: string; column_name: string};
type Model = {name: string; dbName?: string | null; fields: readonly {name: string; dbName?: string | null; kind: string}[]};
export function missingSchemaColumns(columns: Column[], models: readonly Model[] = Prisma.dmmf.datamodel.models) {
  const existing = new Set(columns.map(c => c.table_name + '.' + c.column_name));
  return models.flatMap(model => model.fields.filter(field => field.kind !== 'object').map(field =>
    (model.dbName || model.name) + '.' + (field.dbName || field.name)
  )).filter(column => !existing.has(column));
}
export async function verifyDatabaseSchema(db = prismaCliente) {
  const columns = await db.$queryRaw<Column[]>`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema()`;
  const missing = missingSchemaColumns(columns);
  if (missing.length) throw new Error('Database schema is incompatible with this API. Run prisma migrate deploy before starting. Missing: ' + missing.join(', '));
}
