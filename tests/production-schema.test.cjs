const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
const {test,afterEach}=require('node:test');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const {Prisma}=require('@prisma/client');
const {missingSchemaColumns,verifyDatabaseSchema}=require('../src/database/verifyDatabaseSchema');
const {httpErrorResponse}=require('../src/utils/httpErrorResponse');
const columns=Prisma.dmmf.datamodel.models.flatMap(m=>m.fields.filter(f=>f.kind!=='object').map(f=>({table_name:m.dbName||m.name,column_name:f.dbName||f.name})));
test('accepts a database with every generated Prisma column',async()=>{assert.deepEqual(missingSchemaColumns(columns),[]);await verifyDatabaseSchema({$queryRaw:async()=>columns});});
test('detects missing columns using physical names and ignores relation fields',()=>{
 const models=[{name:'User',dbName:'user',fields:[{name:'lastRead',dbName:'globalChatReadAt',kind:'scalar'},{name:'profiles',kind:'object'}]}];
 assert.deepEqual(missingSchemaColumns([],models),['user.globalChatReadAt']);
 assert.deepEqual(missingSchemaColumns([{table_name:'user',column_name:'globalChatReadAt'}],models),[]);
});
test('blocks startup when the published app needs absent tables or columns',async()=>{
 await assert.rejects(()=>verifyDatabaseSchema({$queryRaw:async()=>columns.filter(c=>!(c.table_name==='user'&&c.column_name==='globalChatReadAt'))}),/user.globalChatReadAt/);
 await assert.rejects(()=>verifyDatabaseSchema({$queryRaw:async()=>columns.filter(c=>c.table_name!=='dating-profile')}),/dating-profile/);
});
test('propagates database connection errors rather than starting partially',async()=>{await assert.rejects(()=>verifyDatabaseSchema({$queryRaw:async()=>{throw Error('offline')}}),/offline/);});
test('does not send Prisma implementation details or schema names to the app',()=>{
 for(const code of ['P2021','P2022']){const result=httpErrorResponse({code,message:'Invalid prisma.user.findFirst(): user.globalChatReadAt missing'});assert.equal(result.status,503);assert.equal(result.body.code,'DATABASE_SCHEMA_OUTDATED');assert.doesNotMatch(result.body.message,/prisma|globalChatReadAt/);}
 const unexpected=httpErrorResponse(Error('secret internal query'));assert.equal(unexpected.status,500);assert.doesNotMatch(unexpected.body.message,/secret/);
});
test('preserves deliberate validation statuses and business error codes',()=>{assert.deepEqual(httpErrorResponse({status:429,code:'LIKE_LIMIT',message:'Limit reached'}),{status:429,body:{code:'LIKE_LIMIT',message:'Limit reached'}});});
test('production npm start applies migrations and the CLI is a runtime dependency',()=>{
 const p=require('../package.json');assert.equal(p.scripts.prestart,'prisma migrate deploy');assert.ok(p.dependencies.prisma);assert.equal(p.devDependencies.prisma,undefined);
 const server=fs.readFileSync(require('node:path').join(__dirname,'../src/server.ts'),'utf8');assert.ok(server.indexOf('await verifyDatabaseSchema()')<server.indexOf('server.listen('));
});
