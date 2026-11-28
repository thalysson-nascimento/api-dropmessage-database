const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
const {test,afterEach}=require('node:test');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const {prismaCliente:db}=require('../src/database/prismaCliente');
const {GetCodeConfirmationEmailUseCase}=require('../src/modules/confirmationCodeEmail/getConfirmation/useCase/getCodeConfirmationEmailUseCase');
const {GetConfirmationCodeEmailRepository}=require('../src/modules/confirmationCodeEmail/getConfirmation/useCase/getCodeConfirmationEmailRepository');
const {GenerateCodeEmail}=require('../src/utils/generateCodeEmail');
const originals=[];function mock(o,k,v){originals.push([o,k,o[k]]);o[k]=v;}afterEach(()=>{while(originals.length){const[o,k,v]=originals.pop();o[k]=v;}});
test('validates the real confirmation result instead of bypassing it',async()=>{
 let called;mock(GetConfirmationCodeEmailRepository.prototype,'confirm',async(...args)=>{called=args;return true;});
 assert.equal(await new GetCodeConfirmationEmailUseCase().execute('owner',123456),true);assert.deepEqual(called,['owner',123456]);
});
test('invalid, expired or consumed codes cannot verify the user',async()=>{
 mock(GetConfirmationCodeEmailRepository.prototype,'confirm',async()=>false);
 await assert.rejects(()=>new GetCodeConfirmationEmailUseCase().execute('owner',123456),e=>e.status===400);
});
test('rejects invalid code formats without querying the repository',async()=>{
 mock(GetConfirmationCodeEmailRepository.prototype,'confirm',async()=>assert.fail('must not query'));
 for(const code of [NaN,12345,1000000,123456.5])await assert.rejects(()=>new GetCodeConfirmationEmailUseCase().execute('owner',code),e=>e.status===400);
});
test('atomically consumes the user-specific unexpired code then verifies the user',async()=>{
 const calls=[];mock(db,'$transaction',async callback=>callback({codeConfirmationEmail:{deleteMany:async query=>{calls.push(query);return {count:1};}},user:{update:async query=>calls.push(query)}}));
 assert.equal(await new GetConfirmationCodeEmailRepository().confirm('owner',123456),true);
 assert.equal(calls[0].where.userId,'owner');assert.equal(calls[0].where.codeConfirmation,123456);
 assert.ok(Math.abs(Date.now()-calls[0].where.updatedAt.gte.getTime()-900000)<1000);
 assert.deepEqual(calls[1],{where:{id:'owner'},data:{verificationTokenEmail:true}});
});
test('does not update the user when no matching code can be consumed',async()=>{
 mock(db,'$transaction',async callback=>callback({codeConfirmationEmail:{deleteMany:async()=>({count:0})},user:{update:async()=>assert.fail('must not verify')}}));
 assert.equal(await new GetConfirmationCodeEmailRepository().confirm('owner',123456),false);
});
test('generated confirmation codes always contain six digits',()=>{for(let i=0;i<100;i++)assert.match(String(GenerateCodeEmail.generateCode()),/^[1-9][0-9]{5}$/);});
