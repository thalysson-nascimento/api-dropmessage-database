require('./config.cjs').configure();require('ts-node/register/transpile-only');
const assert=require('node:assert/strict');const {SOPHIA_COPY}=require('../../src/modules/ai/ai-profiles/sophia-copy');
const base='http://127.0.0.1:3001';
async function main(){assert.equal((await fetch(base+'/local/health').then(r=>r.json())).mode,'local');
 const login=await fetch(base+'/auth/user-credentials',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'antiga@datingmatch.local',password:'DatingLocal123!'})});assert.equal(login.status,200);
 const session=await login.json();
 for(const language of ['pt','en']){const response=await fetch(base+'/ai-profiles?language='+language,{headers:{Authorization:'Bearer '+session.token}});assert.equal(response.status,200);const sophia=(await response.json()).find(p=>p.slug==='sophia');assert.ok(sophia);assert.equal(sophia.bio,SOPHIA_COPY[language].bio);assert.equal(sophia.description,SOPHIA_COPY[language].description);}
 console.log('PASS: Sophia biography and description returned correctly in Portuguese and English by local API.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
