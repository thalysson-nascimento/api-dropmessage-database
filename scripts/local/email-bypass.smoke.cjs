// Run against npm run dev:local only; config rejects hosted databases.
require('./config.cjs').configure();
const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');
const db=new PrismaClient();
const base='http://127.0.0.1:3001';
async function post(path,body){return fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}
async function main(){
 const health=await fetch(base+'/local/health').then(r=>r.json());assert.equal(health.mode,'local');
 const email='bypass-'+Date.now()+'@example.com';
 const account={name:'Teste Email Local',email,password:'DatingLocal123!',language:'Portuguese',codeLanguage:'pt',countryLanguage:'BR'};
 const created=await post('/auth/create-account',account);assert.equal(created.status,201,await created.clone().text());
 const {data}=await created.json();assert.equal(data.verificationTokenEmail,false);
 assert.equal((await db.user.findUnique({where:{id:data.id}})).verificationTokenEmail,false);
 const login=await post('/auth/user-credentials',{email,password:account.password});assert.equal(login.status,200);
 const session=await login.json();assert.ok(session.token);assert.equal(session.userVerificationData.verificationTokenEmail,false);
 assert.equal(session.userVerificationData.isUploadAvatar,false);
 // Existing accounts skip confirmation only after successful password validation.
 await db.user.update({where:{id:data.id},data:{verificationTokenEmail:false}});
 const rejected=await post('/auth/user-credentials',{email,password:'wrong-password'});assert.ok(rejected.status>=400);
 assert.equal((await db.user.findUnique({where:{id:data.id}})).verificationTokenEmail,false);
 const existing=await post('/auth/user-credentials',{email,password:account.password});assert.equal(existing.status,200);
 assert.equal((await existing.json()).userVerificationData.verificationTokenEmail,false);
 assert.equal((await db.user.findUnique({where:{id:data.id}})).verificationTokenEmail,false);
 const duplicate=await post('/auth/create-account',account);assert.equal(duplicate.status,409);
 console.log('PASS: no automatic email bypass in local signup/login; incomplete profile preserved, wrong password and duplicates rejected.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());
