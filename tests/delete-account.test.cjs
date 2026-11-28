const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
const {test,afterEach}=require('node:test');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const {prismaCliente:db}=require('../src/database/prismaCliente');
const {DeleteAccountRepository}=require('../src/modules/delete-account/useCase/deleteAccountRepository');
const {DeleteAccountUseCase}=require('../src/modules/delete-account/useCase/deleteAccountUseCase');
const {DeleteAccountController}=require('../src/modules/delete-account/useCase/deleteAccountController');
const original=db.$transaction;afterEach(()=>{db.$transaction=original});
test('removes only account-dependent restrictive links before deleting the account in one transaction',async()=>{
 const calls=[];const tx={profilePhoto:{findMany:async()=>[]},directUploadSession:{findMany:async()=>[]},avatarCloudinary:{findUnique:async()=>null},user:{delete:async q=>{calls.push(['user',q]);return {password:'never return credentials'};}}};
 for(const name of ['reportProblem','likeUser','userHobby','aIConversation'])tx[name]={deleteMany:async q=>{calls.push([name,q]);return {count:1}}};
 db.$transaction=async(cb,options)=>{assert.equal(options.timeout,30000);return cb(tx)};
 assert.deepEqual(await new DeleteAccountRepository().deleteAccountByUserId('owner'),{deleted:true});
 assert.deepEqual(calls.map(c=>c[0]),['reportProblem','likeUser','userHobby','aIConversation','user']);
 assert.deepEqual(calls[0][1].where,{OR:[{userId:'owner'},{match:{OR:[{initiatorId:'owner'},{recipientId:'owner'}]}}]});
 assert.deepEqual(calls[1][1].where,{OR:[{actorId:'owner'},{targetUserId:'owner'}]});
 for(const i of [2,3])assert.deepEqual(calls[i][1].where,{userId:'owner'});
});
test('a failed dependent cleanup never proceeds to user deletion',async()=>{
 let deleted=false;db.$transaction=async cb=>cb({profilePhoto:{findMany:async()=>[]},directUploadSession:{findMany:async()=>[]},avatarCloudinary:{findUnique:async()=>null},reportProblem:{deleteMany:async()=>{throw Error('db failure')}},user:{delete:async()=>{deleted=true;}}});
 await assert.rejects(()=>new DeleteAccountRepository().deleteAccountByUserId('owner'),/db failure/);assert.equal(deleted,false);
});
test('an already completed deletion can be retried without returning user data',async()=>{
 const useCase=new DeleteAccountUseCase();useCase.repository={findUserById:async()=>null,deleteAccountByUserId:async()=>assert.fail('already deleted')};
 assert.deepEqual(await useCase.execute('owner'),{deleted:true});
});
test('controller delegates database failures to the sanitized HTTP error middleware',async()=>{
 const c=new DeleteAccountController();const failure=Object.assign(Error('secret SQL'),{code:'P2003'});c.useCase={execute:async()=>{throw failure}};
 let forwarded;await c.handle({id_client:'owner'},{json:()=>assert.fail('no success')},e=>forwarded=e);assert.equal(forwarded,failure);
});
