require('./config.cjs').configure();
const assert=require('node:assert/strict');
const base='http://127.0.0.1:3001';
async function main(){
 assert.equal((await fetch(base+'/local/health').then(r=>r.json())).mode,'local');
 const account={name:'Teste Goals Local',email:'goals-'+Date.now()+'@example.com',password:'DatingLocal123!',language:'Portuguese',codeLanguage:'pt',countryLanguage:'BR'};
 const post=body=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const created=await fetch(base+'/auth/create-account',post(account));assert.equal(created.status,201);
 const login=await fetch(base+'/auth/user-credentials',post({email:account.email,password:account.password}));assert.equal(login.status,200);
 const session=await login.json();const headers={'Content-Type':'application/json',Authorization:'Bearer '+session.token};
 const fresh=await fetch(base+'/dating/profile',{headers}).then(r=>r.json());assert.equal(fresh.lookingFor,'');
 const draft={name:account.name,bio:'',dateOfBirth:'',heightCm:null,gender:'',lookingFor:'',relationshipGoal:'',relationshipGoals:['casual','chat','friendship'],interests:[],answers:[],photoIds:[],publish:false};
 async function save(body){return fetch(base+'/dating/profile',{method:'PUT',headers,body:JSON.stringify(body)});}
 const saved=await save(draft);assert.equal(saved.status,200,await saved.clone().text());
 assert.deepEqual((await saved.json()).relationshipGoals,draft.relationshipGoals);
 const loaded=await fetch(base+'/dating/profile',{headers}).then(r=>r.json());assert.deepEqual(loaded.relationshipGoals,draft.relationshipGoals);assert.equal(loaded.relationshipGoal,'casual');assert.equal(loaded.lookingFor,'');
 for(const preference of ['male','female','both']){const chosen=await save({...draft,lookingFor:preference});assert.equal(chosen.status,200);assert.equal((await chosen.json()).lookingFor,preference);}
 for(const goals of [['casual','chat','friendship','dating'],['chat','chat']])assert.equal((await save({...draft,relationshipGoals:goals})).status,422);
 assert.deepEqual((await fetch(base+'/dating/profile',{headers}).then(r=>r.json())).relationshipGoals,draft.relationshipGoals);
 const legacy={...draft,relationshipGoal:'serious'};delete legacy.relationshipGoals;
 const compatible=await save(legacy);assert.equal(compatible.status,200);assert.deepEqual((await compatible.json()).relationshipGoals,['serious']);
 console.log('PASS: local API persists/reloads three choices, rejects four and duplicate choices without losing data, accepts legacy single choice; no default preference and all three explicit preferences persist.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
