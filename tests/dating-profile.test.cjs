const fs=require('node:fs');const ts=require('typescript');const assert=require('node:assert/strict');const {test,afterEach}=require('node:test');const {randomUUID}=require('node:crypto');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const Module=require('node:module').Module;const redisPath=require.resolve('../src/lib/redis.ts');const stub=new Module(redisPath,module);stub.loaded=true;stub.exports={client:{set:async()=>{}},subscriberClient:{}};require.cache[redisPath]=stub;
const {prismaCliente:db}=require('../src/database/prismaCliente');
const {profileDraftSchema,ageFromBirth,distanceKm,encodeCursor,decodeCursor}=require('../src/modules/dating-profile/datingProfileContract');
const {DATING_INTERESTS,DATING_PROMPTS}=require('../src/modules/dating-profile/datingCatalog');
const {serializeProfile}=require('../src/modules/dating-profile/datingProfileRepository');
const {DatingProfileUseCase}=require('../src/modules/dating-profile/datingProfileUseCase');
const {parseMediaIntent}=require('../src/modules/media-upload/mediaUploadContract');
const {CreateNotificationUseCase}=require('../src/modules/notification/create-notification/useCase/createNotificationUseCase');
const originals=[];function mock(o,k,v){originals.push([o,k,o[k]]);o[k]=v;}afterEach(()=>{while(originals.length){const[o,k,v]=originals.pop();o[k]=v;}});
function draft(){return {name:'Ana',bio:'Hello',dateOfBirth:'1995-01-02',heightCm:170,gender:'female',lookingFor:'both',relationshipGoal:'serious',interests:['music-1'],answers:[{promptId:'about-1',answer:'At home'}],photoIds:['one','two','three'],publish:true};}
function user(id='owner'){return {id,userHashPublic:id+'-public',name:'Ana',email:'private@example.test',createdAt:new Date('2026-01-01'),isDeactivated:false,verificationTokenEmail:true,datingProfile:{heightCm:170,relationshipGoal:'serious',published:true,legacy:true,answers:[],latitude:-23,longitude:-46},profilePhotos:[{id:'photo',image:'asset',thumbnail:null,version:1}],avatar:null,About:{dateOfBirth:'01/02/1995',gender:'female',interests:'both'},UserDescription:{description:'Bio'},UserLocation:null,hobbies:[]};}
test('requires three photos, valid adulthood and complete fields only on publication',()=>{assert.equal(profileDraftSchema.safeParse(draft()).success,true);assert.equal(profileDraftSchema.safeParse({...draft(),photoIds:['one','two']}).success,false);assert.equal(profileDraftSchema.safeParse({...draft(),photoIds:[],dateOfBirth:'',gender:'',heightCm:null,relationshipGoal:'',publish:false}).success,true);assert.equal(profileDraftSchema.safeParse({...draft(),dateOfBirth:'2025-01-01'}).success,false);assert.equal(profileDraftSchema.safeParse({...draft(),dateOfBirth:'2001-02-29'}).success,false);});
test('enforces interest, prompt, photo ownership identifiers and duplicate limits',()=>{assert.ok(DATING_INTERESTS.length>=100);assert.equal(new Set(DATING_INTERESTS.map(i=>i.id)).size,DATING_INTERESTS.length);assert.equal(profileDraftSchema.safeParse({...draft(),interests:['invented']}).success,false);assert.equal(profileDraftSchema.safeParse({...draft(),interests:['music-1','music-1']}).success,false);assert.equal(profileDraftSchema.safeParse({...draft(),answers:Array.from({length:5},(_,i)=>({promptId:DATING_PROMPTS[i].id,answer:'Hello'}))}).success,false);assert.equal(profileDraftSchema.safeParse({...draft(),answers:[{promptId:'about-1',answer:'x'.repeat(341)}]}).success,false);assert.equal(profileDraftSchema.safeParse({...draft(),photoIds:['one','one','two']}).success,false);});
test('age and distance calculations handle boundary dates and missing location',()=>{assert.equal(ageFromBirth('2008-11-26',new Date('2026-11-26T00:00:00Z')),18);assert.equal(ageFromBirth('2008-11-27',new Date('2026-11-26T00:00:00Z')),null);assert.equal(distanceKm(null,null),null);assert.equal(distanceKm({latitude:0,longitude:0},{latitude:0,longitude:1}),111);});
test('cursor validates and round-trips timestamp plus tie-breaker id',()=>{const record={id:randomUUID(),createdAt:new Date('2026-01-01T00:00:00Z')};assert.deepEqual(decodeCursor(encodeCursor(record)),record);assert.throws(()=>decodeCursor('invalid'));assert.throws(()=>decodeCursor(['a']));assert.equal(decodeCursor(undefined),null);});
test('public profiles never expose email, birthday, coordinates or asset identifiers',()=>{const result=serializeProfile(user(),user());assert.equal(result.age>18,true);assert.equal('email'in result,false);assert.equal('dateOfBirth'in result,false);assert.equal('latitude'in result,false);assert.equal('image'in result.photos[0],false);assert.equal(serializeProfile(user(),user(),true).dateOfBirth,'1995-01-02');});
test('profile-photo direct uploads require both signed image and thumbnail roles',()=>{const intent={domain:'profile-photo',clientRequestId:randomUUID(),metadata:{},assets:[{role:'image',fileName:'a.webp',mimeType:'image/webp',bytes:100},{role:'thumbnail',fileName:'thumb.webp',mimeType:'image/webp',bytes:20}]};assert.equal(parseMediaIntent(intent).domain,'profile-photo');assert.throws(()=>parseMediaIntent({...intent,assets:intent.assets.slice(0,1)}));assert.throws(()=>parseMediaIntent({...intent,metadata:{userId:'someone'}}));});
test('discovery is paginated and excludes own, unverified, deactivated, passed and liked users',async()=>{const u=user();let query;mock(db.user,'findFirst',async()=>u);mock(db.user,'findMany',async q=>{query=q;return Array.from({length:21},(_,i)=>({...user(String(i)),id:randomUUID()}));});const result=await new DatingProfileUseCase().list('owner',undefined);assert.equal(result.items.length,20);assert.ok(result.nextCursor);assert.equal(query.take,21);const eligible=query.where.AND[0];assert.equal(eligible.id.not,'owner');assert.equal(eligible.isDeactivated,false);assert.equal(eligible.verificationTokenEmail,true);assert.deepEqual(eligible.passedByProfiles,{none:{userId:'owner'}});assert.deepEqual(eligible.likedByUsers,{none:{actorId:'owner'}});});
test('likes endpoint lists only the authenticated actor and finishes with null cursor',async()=>{let query;mock(db.user,'findFirst',async()=>user());mock(db.user,'findMany',async q=>{query=q;return [user('other')];});const result=await new DatingProfileUseCase().list('owner',undefined,true);assert.equal(result.nextCursor,null);assert.deepEqual(query.where.AND[0].likedByUsers,{some:{actorId:'owner'}});});
test('invalid cursor fails before querying the feed',async()=>{mock(db.user,'findFirst',async()=>user());mock(db.user,'findMany',async()=>assert.fail('should not query'));await assert.rejects(()=>new DatingProfileUseCase().list('owner','broken'),e=>e.status===400);});
test('saving rejects foreign photos before changing profile data',async()=>{mock(db,'$transaction',async callback=>callback({$queryRawUnsafe:async()=>{},user:{findFirst:async()=>user(),update:async()=>assert.fail('should not update')},profilePhoto:{findMany:async()=>[]}}));await assert.rejects(()=>new DatingProfileUseCase().save('owner',draft()),e=>e.status===422);});
test('repeated profile likes do not spend another like or generate another notice',async()=>{mock(db.user,'findFirst',async()=>user('other'));mock(db,'$transaction',async callback=>callback({$queryRawUnsafe:async()=>{},user:{count:async()=>2},likeUser:{findUnique:async()=>({id:'existing'})},match:{findFirst:async()=>null}}));const result=await new DatingProfileUseCase().decide('owner','other-public',{action:'like'});assert.deepEqual(result,{liked:true,matchId:null});});
test('self interactions are rejected',async()=>{mock(db.user,'findFirst',async()=>user('owner'));await assert.rejects(()=>new DatingProfileUseCase().decide('owner','owner-public',{action:'like'}),e=>e.status===404);await assert.rejects(()=>new DatingProfileUseCase().comment('owner','owner-public',{content:'Hi'}),e=>e.status===404);});
test('unread count ignores own, removed and expired messages using stored read cutoff',async()=>{const cutoff=new Date();let query;mock(db.user,'findFirst',async()=>({globalChatReadAt:cutoff}));mock(db.globalChatMessage,'count',async q=>{query=q;return 7;});const result=await new DatingProfileUseCase().unread('owner');assert.deepEqual(result,{count:7,hasUnread:true});assert.equal(query.where.userId.not,'owner');assert.equal(query.where.deletedAt,null);assert.deepEqual(query.where.createdAt,{gt:cutoff});assert.equal(query.where.OR.length,2);});
test('marking read uses server time and cannot replace a more recent cutoff',async()=>{let update;mock(db.user,'updateMany',async q=>{update=q;return {count:1};});mock(db.user,'findFirst',async()=>({globalChatReadAt:new Date()}));mock(db.globalChatMessage,'count',async()=>0);assert.equal((await new DatingProfileUseCase().read('owner')).count,0);assert.equal(update.where.id,'owner');assert.ok(update.where.globalChatReadAt.lt instanceof Date);assert.equal(update.data.globalChatReadAt,update.where.globalChatReadAt.lt);});

test('legacy interests retain their selection in the new profile editor',()=>{const u=user();u.hobbies=[{hobby:{key:'soccer'}},{hobby:{key:'gym'}}];assert.deepEqual(serializeProfile(u,u,true).interests,['sports-4','wellbeing-4']);});

test('profile migration is additive, transactional and retains legacy avatars and interactions',()=>{const sql=fs.readFileSync(require('node:path').join(__dirname,'../prisma/migrations/20261127010000_persistent_dating_profiles/migration.sql'),'utf8');assert.ok(sql.startsWith('BEGIN;'));assert.ok(sql.trim().endsWith('COMMIT;'));assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM/i);assert.match(sql,/legacy-avatar-/);assert.match(sql,/legacy-like-/);assert.match(sql,/ON CONFLICT/);});

test('legacy hobby rows keep their IDs and existing AI relationships when saving',()=>{const {storageInterestKey}=require('../src/modules/dating-profile/datingProfileContract');assert.equal(storageInterestKey('sports-4'),'soccer');assert.equal(storageInterestKey('wellbeing-4'),'gym');assert.equal(storageInterestKey('creative-1'),'dating:creative-1');});

test('the owner can resume uploaded draft photos while public queries keep attached-only filtering',async()=>{const {DatingProfileRepository,profileInclude}=require('../src/modules/dating-profile/datingProfileRepository');let query;mock(db.user,'findFirst',async q=>{query=q;return user();});await new DatingProfileRepository().own('owner');assert.equal(query.where.id,'owner');assert.equal(query.include.profilePhotos.where,undefined);assert.deepEqual(profileInclude.profilePhotos.where,{attached:true});});

test('retrying an existing like recovers the active match without a second charge or notice',async()=>{
 let lookup;
 mock(db.user,'findFirst',async()=>user('other'));
 mock(db,'$transaction',async callback=>callback({$queryRawUnsafe:async()=>{},user:{count:async()=>2},likeUser:{findUnique:async()=>({id:'existing'})},match:{findFirst:async query=>{lookup=query;return {id:'active-match'};}}}));
 const result=await new DatingProfileUseCase().decide('owner','other-public',{action:'like'});
 assert.deepEqual(result,{liked:true,matchId:'active-match'});assert.equal(lookup.where.unMatch,false);assert.equal(lookup.where.OR.length,2);
});

test('relationship goals accept three unique choices and preserve old clients',()=>{
 const parsed=profileDraftSchema.parse({...draft(),relationshipGoals:['casual','chat','friendship']});
 assert.deepEqual(parsed.relationshipGoals,['casual','chat','friendship']);assert.equal(parsed.relationshipGoal,'casual');
 assert.deepEqual(profileDraftSchema.parse(draft()).relationshipGoals,['serious']);
 for(const goals of [['casual','chat','friendship','dating'],['chat','chat'],['invented']])
  assert.equal(profileDraftSchema.safeParse({...draft(),relationshipGoals:goals}).success,false);
 assert.equal(profileDraftSchema.safeParse({...draft(),relationshipGoals:[]}).success,false);
 const empty=profileDraftSchema.parse({...draft(),publish:false,relationshipGoals:[]});
 assert.equal(empty.relationshipGoal,'');assert.deepEqual(empty.relationshipGoals,[]);
});
test('serializes all selected goals and falls back to a legacy single choice',()=>{
 const u=user();assert.deepEqual(serializeProfile(u,u,true).relationshipGoals,['serious']);
 u.datingProfile.relationshipGoal='casual';u.datingProfile.relationshipGoals=['casual','chat','friendship'];
 assert.deepEqual(serializeProfile(u,u,true).relationshipGoals,['casual','chat','friendship']);
});

test('requires an explicit dating preference on publication but permits incomplete drafts',()=>{
 assert.equal(profileDraftSchema.safeParse({...draft(),lookingFor:'',publish:false}).success,true);
 assert.equal(profileDraftSchema.safeParse({...draft(),lookingFor:''}).success,false);
 assert.equal(profileDraftSchema.safeParse({...draft(),lookingFor:'unknown',publish:false}).success,false);
 for(const preference of ['male','female','both'])assert.equal(profileDraftSchema.safeParse({...draft(),lookingFor:preference}).success,true);
 const u=user();u.About=null;assert.equal(serializeProfile(u,u,true).lookingFor,'');
 for(const preference of ['male','female','both','']){u.About={interests:preference};assert.equal(serializeProfile(u,u,true).lookingFor,preference);}
});

test('Sophia biography is localized while other AI profiles keep their saved copy',async()=>{
 const {ListIAProfileRepository}=require('../src/modules/ai/ai-profiles/list-ai-profiles/useCase/useCase/listIAProfile/listIAProfileRepository');
 const {ListIAProfileUseCase}=require('../src/modules/ai/ai-profiles/list-ai-profiles/useCase/useCase/listIAProfile/listIAProfileUseCase');
 const {SOPHIA_COPY}=require('../src/modules/ai/ai-profiles/sophia-copy');
 mock(ListIAProfileRepository.prototype,'userLanguage',async()=>({language:'pt',interests:'female'}));
 const fixture=slug=>({slug,name:slug,bio:'Saved bio',description:'Saved description',avatarUrl:'fixture',traits:[],interests:[],lifestyles:[]});
 mock(ListIAProfileRepository.prototype,'list',async()=>[fixture('sophia'),fixture('david')]);
 const portuguese=await new ListIAProfileUseCase().execute('owner');
 assert.equal(portuguese[0].bio,SOPHIA_COPY.pt.bio);assert.equal(portuguese[0].description,SOPHIA_COPY.pt.description);
 const english=await new ListIAProfileUseCase().execute('owner','en');assert.equal(english[0].bio,SOPHIA_COPY.en.bio);
 assert.equal(english[1].bio,'Saved bio');assert.equal(english[1].description,'Saved description');
});

test('rejects name, birthday or identity changes after registration before any profile write',async()=>{
 for(const change of [{name:'Changed'},{dateOfBirth:'1996-01-02'},{gender:'male'}]){
  mock(db,'$transaction',async callback=>callback({$queryRawUnsafe:async()=>{},user:{findFirst:async()=>user()},profilePhoto:{findMany:async()=>assert.fail('identity must be checked first')}}));
  await assert.rejects(()=>new DatingProfileUseCase().save('owner',{...draft(),...change}),e=>e.status===422);
 }
});
test('identity locking allows initial onboarding, preserves legacy birth dates and leaves editable fields alone',()=>{
 const {assertProfileIdentity}=require('../src/modules/dating-profile/profileIdentity');
 const u=user();assert.doesNotThrow(()=>assertProfileIdentity(u,draft()));
 assert.doesNotThrow(()=>assertProfileIdentity(u,{...draft(),bio:'New phrase',heightCm:180,lookingFor:'male'}));
 assert.throws(()=>assertProfileIdentity(u,{...draft(),dateOfBirth:'1996-01-02'}));
 u.datingProfile.published=false;
 assert.doesNotThrow(()=>assertProfileIdentity(u,{...draft(),dateOfBirth:'1996-01-02',gender:'male'}));
 assert.throws(()=>assertProfileIdentity(u,{...draft(),name:'Another name'}));
});


test('legacy US birthdays serialize to valid ISO and do not block editing any profile section',()=>{
 const {assertProfileIdentity}=require('../src/modules/dating-profile/profileIdentity');
 const {birthDateISO}=require('../src/modules/dating-profile/birthDate');
 for(const [stored,iso] of [['10/15/1987','1987-10-15'],['01/02/1995','1995-01-02'],['15/10/1987','1987-10-15'],['1987-10-15','1987-10-15']]) {
  const u=user();u.About.dateOfBirth=stored;
  const profile=serializeProfile(u,u,true);
  assert.equal(profile.dateOfBirth,iso);assert.equal(birthDateISO(stored),iso);
  const editable={...draft(),dateOfBirth:profile.dateOfBirth,publish:false,bio:'Updated biography'};
  assert.equal(profileDraftSchema.safeParse(editable).success,true);
  assert.doesNotThrow(()=>assertProfileIdentity(u,editable));
  assert.throws(()=>assertProfileIdentity(u,{...editable,dateOfBirth:'1990-01-01'}));
 }
 assert.equal(profileDraftSchema.safeParse({...draft(),dateOfBirth:'1987-15-10'}).success,false);
});


test('profile details report whether the viewer already liked the selected person',async()=>{
 mock(db.user,'findFirst',async q=>q.where.userHashPublic?user('other'):user('owner'));
 for(const liked of [false,true]) {
  mock(db.likeUser,'findUnique',async q=>{assert.deepEqual(q.where.actorId_targetUserId,{actorId:'owner',targetUserId:'other'});return liked?{id:'like'}:null;});
  const p=await new DatingProfileUseCase().detail('owner','other-public');
  assert.equal(p.viewerHasLiked,liked);assert.equal(p.id,'other-public');assert.equal('dateOfBirth' in p,false);
 }
});

test('a premium reciprocal like from a notification creates one match and skips free quota',async()=>{
 const created=[];let matchWrites=0,noticeId=0;
 mock(db.user,'findFirst',async()=>user('other'));
 mock(db.notification,'findUnique',async()=>null);
 const tx={$queryRawUnsafe:async()=>{},user:{count:async()=>2},
  likeUser:{findUnique:async q=>q.where.actorId_targetUserId.actorId==='other'?{id:'incoming-like'}:null,create:async q=>created.push(q.data)},
  stripeSignature:{findFirst:async()=>({status:'active'})},
  rewardTracking:{findUnique:async()=>assert.fail('premium must not consume free quota')},
  profilePass:{deleteMany:async()=>{}},notification:{create:async()=>({id:'notice-'+(++noticeId)})},
  match:{findFirst:async()=>null,create:async()=>{matchWrites++;return {id:'reciprocal-match'};}}
 };
 mock(db,'$transaction',async callback=>callback(tx));
 const result=await new DatingProfileUseCase().decide('owner','other-public',{action:'like'});
 assert.deepEqual(result,{liked:true,matchId:'reciprocal-match'});
 assert.deepEqual(created,[{actorId:'owner',targetUserId:'other'}]);assert.equal(matchWrites,1);assert.equal(noticeId,3);
});
