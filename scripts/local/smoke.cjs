const assert=require('node:assert/strict');const base='http://127.0.0.1:3001';
async function login(email){const r=await fetch(base+'/auth/user-credentials',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'DatingLocal123!'})});assert.equal(r.status,200,await r.clone().text());return r.json();}
async function main(){const session=await login('antiga@datingmatch.local');const headers={Authorization:'Bearer '+session.token,'Content-Type':'application/json'};
async function req(path,method='GET',body){const r=await fetch(base+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,200,path+': '+await r.clone().text());return r.json();}
const own=await req('/dating/profile');assert.equal(own.legacy,true);assert.equal(own.countryCode,'BR');assert.equal(own.interests.length,0);
const discovery=await req('/dating/discover');assert.ok(discovery.items.length>0);assert.ok(discovery.items[0].photos[0].url.startsWith(base+'/local/images/'));
let cursor,ids=[];do{const page=await req('/global-chat'+(cursor?'?cursor='+encodeURIComponent(cursor):''));assert.ok(page.messages.length<=20);ids.push(...page.messages.map(m=>m.id));cursor=page.nextCursor;}while(cursor);assert.ok(ids.length>=55);assert.equal(new Set(ids).size,ids.length);
const count=await req('/notification/unread-count');assert.equal(typeof count.count,'number');const notices=await req('/notification');assert.ok(notices.items.length>=7);assert.equal((await req('/notification/unread-count')).count,0);
const chats=await req('/list-chat');assert.ok(chats.length>=2);
const match=await req('/dating/profiles/local-profile-2/decision','POST',{action:'like'});assert.ok(match.matchId);
const tiny='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJXkAAAAASUVORK5CYII=';
const privateHistory=await req('/send-message?matchId=11111111-1111-4111-8111-000000002003');assert.ok(privateHistory.messages.some(m=>m.viewOnce && m.imageUrl===null));
const privatePhoto=await req('/local/upload','POST',{domain:'private-chat',metadata:{matchId:'11111111-1111-4111-8111-000000002003',viewOnce:true},data:tiny});assert.equal(privatePhoto.imageUrl,null);
const timeline=await req('/local/upload','POST',{domain:'timeline',metadata:{expirationTimer:'24h'},data:tiny});assert.equal(timeline.sharedPostSuccess,true);
const google=await fetch(base+'/auth/create-account-with-google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'local-google-fixture'})});assert.equal(google.status,200);
const photo=await req('/local/upload','POST',{domain:'global-chat',metadata:{viewOnce:true},data:tiny});assert.equal(photo.imageUrl,null);assert.equal(photo.viewOnce,true);
const response=await fetch(base+'/local/upload',{method:'POST',headers,body:JSON.stringify({domain:'global-chat',data:'data:text/plain;base64,SGVsbG8='})});assert.equal(response.status,422);
const premium=await login('premium@datingmatch.local');const premiumStatus=await fetch(base+'/active-subscription',{headers:{Authorization:'Bearer '+premium.token}}).then(r=>r.json());assert.equal(premiumStatus.activeSubscription,true);
const actor=await login('perfil20@datingmatch.local');const actorHeaders={Authorization:'Bearer '+actor.token,'Content-Type':'application/json'};
const subscribed=await fetch(base+'/local/subscribe',{method:'POST',headers:actorHeaders,body:'{}'}).then(r=>r.json());assert.equal(subscribed.simulated,true);
const canceled=await fetch(base+'/stripe/cancel-subscripton',{method:'POST',headers:actorHeaders,body:'{}'}).then(r=>r.json());assert.equal(canceled.simulated,true);
const {assertLocal}=require('./config.cjs');assert.throws(()=>assertLocal('postgresql://remote.example.com/datingmatch_local'));assert.throws(()=>assertLocal('postgresql://127.0.0.1/other_database'));
console.log('LOCAL INTEGRATION PASSED: Google mock, private photo history/upload, timeline, simulated checkout, database guard; login, legacy profile, discovery/photos, 3 history pages, notifications/read counter, chats, reciprocal match, global image upload privacy, validation and premium status.');}
main().catch(e=>{console.error(e.message);process.exitCode=1});
