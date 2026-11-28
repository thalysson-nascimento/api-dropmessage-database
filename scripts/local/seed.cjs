const {configure,assertLocal}=require('./config.cjs');configure();
const {PrismaClient}=require('@prisma/client');const bcrypt=require('bcrypt');const db=new PrismaClient();
const uuid=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');
const image=i=>'local-fixtures/'+(i%2?'ai-sophia.png':'ai-david.png');
async function seed(){assertLocal(process.env.DATABASE_URL);require('ts-node/register/transpile-only');
 for(const [file,method] of [['countries','seedCountries'],['categories','seedCategories'],['hobbies','seedHobbies']])await require('../../prisma/seeds/hobbies/'+file+'.seed')[method](db);
 const password=await bcrypt.hash('DatingLocal123!',10);
 const people=['Alex Local','Marina','Rafael','Laura','Lucas','Camila','Pedro','Julia','Bruno','Sofia','Daniel','Ana','Gabriel','Beatriz','Mateus','Lara','Felipe','Clara','Gustavo','Isabela','Thiago','Manuela','Andre','Helena','Diego','Alice','David','Sophia','Conta Premium','Conta Completa'];
 await db.$transaction(async tx=>{
 for(let i=0;i<people.length;i++){
 const id=uuid(i+1), legacy=i===0, email=i===0?'antiga@datingmatch.local':i===26?'limite@datingmatch.local':i===28?'premium@datingmatch.local':i===29?'completa@datingmatch.local':`perfil${i}@datingmatch.local`;
 const data={name:people[i],email,password,userHashPublic:`local-profile-${i+1}`,verificationTokenEmail:true,isUploadAvatar:true,validatorLocation:true,isDeactivated:i===25,ActivePlanGolFreeTrial:false};
 await tx.user.upsert({where:{id},create:{id,...data},update:data});
 await tx.aboutMe.upsert({where:{userId:id},create:{userId:id,dateOfBirth:'1995-05-20',gender:i%2?'female':'male',interests:'both'},update:{}});
 await tx.userDescription.upsert({where:{userId:id},create:{userId:id,description:'Café, viagens e boas conversas. Vamos nos conhecer?'},update:{}});
 await tx.userLocation.upsert({where:{userId:id},create:{userId:id,city:'Fortaleza',state:'Ceará',stateCode:'CE',continent:'South America',country:'Brasil',countryCode:'BR',currency:'BRL'},update:{}});
 await tx.avatarCloudinary.upsert({where:{userId:id},create:{userId:id,image:image(i),thumbnail:image(i),fileName:'fixture.png',format:'png',optimizedSize:100000},update:{}});
 await tx.datingProfile.upsert({where:{userId:id},create:{userId:id,published:true,legacy,heightCm:legacy?null:170+i%15,relationshipGoal:legacy?'':'serious',latitude:-3.73,longitude:-38.52,answers:legacy?[]:[{promptId:'about-6',answer:'Uma boa conversa e uma viagem inesperada.'}]},update:{}});
 for(let j=0;j<(legacy?1:3);j++)await tx.profilePhoto.upsert({where:{id:uuid(1000+i*3+j)},create:{id:uuid(1000+i*3+j),userId:id,image:image(i),thumbnail:image(i),fileName:'fixture.png',format:'png',bytes:100000,position:j,attached:true},update:{}});
 await tx.rewardTracking.upsert({where:{userId:id},create:{userId:id,totalLikes:16,cycleExpiresAt:new Date(Date.now()+86400000)},update:{}});
 if(i===26)await tx.rewardTracking.update({where:{userId:id},data:{totalLikes:0,rewardLikesAvailable:0,cycleExpiresAt:new Date(Date.now()+86400000)}});
 await tx.completeData.upsert({where:{id:uuid(9000+i)},create:{id:uuid(9000+i),userId:id,address:'Endereço fictício',neighborhood:'Centro',state:'CE',city:'Fortaleza'},update:{}});
 await tx.loggedUsers.upsert({where:{userId:id},create:{userId:id},update:{}});
 await tx.language.upsert({where:{userId:id},create:{userId:id,name:'Português',code:'pt',country:'BR'},update:{}});
 if(!legacy){for(const hobby of await tx.hobby.findMany({where:{key:{startsWith:'dating:'}},take:3}))await tx.userHobby.upsert({where:{userId_hobbyId:{userId:id,hobbyId:hobby.id}},create:{userId:id,hobbyId:hobby.id},update:{}});}
 }
 // A reciprocal like still pending on Alex's side exercises the actual match creation.
 await tx.likeUser.upsert({where:{actorId_targetUserId:{actorId:uuid(2),targetUserId:uuid(1)}},create:{actorId:uuid(2),targetUserId:uuid(1)},update:{}});
 for(const i of [3,4]){const matchId=uuid(2000+i);await tx.match.upsert({where:{id:matchId},create:{id:matchId,initiatorId:uuid(1),recipientId:uuid(i)},update:{}});
 if(i===3)for(let j=0;j<8;j++)await tx.message.upsert({where:{id:uuid(3000+j)},create:{id:uuid(3000+j),matchId,userId:uuid(j%2?1:i),content:'Mensagem privada de exemplo '+(j+1),createdAt:new Date(Date.now()-(8-j)*60000)},update:{}});
 }
 for(let i=0;i<55;i++)await tx.globalChatMessage.upsert({where:{id:uuid(4000+i)},create:{id:uuid(4000+i),userId:uuid(i%8+1),type:i%12===0?'IMAGE':'TEXT',content:i%12===0?null:'Conversa na comunidade · mensagem '+(i+1),image:i%12===0?image(i):null,fileName:i%12===0?'fixture.png':null,format:i%12===0?'png':null,viewOnce:i===36||i===48,expiresAt:null,createdAt:new Date(Date.now()-(55-i)*60000)},update:{}});
 for(let i=0;i<8;i++)await tx.globalChatComment.upsert({where:{id:uuid(5000+i)},create:{id:uuid(5000+i),messageId:uuid(4050),userId:uuid(i+2),content:'Gostei da ideia! Vamos conversar.'},update:{}});
 for(let i=0;i<6;i++)await tx.notification.upsert({where:{id:uuid(6000+i)},create:{id:uuid(6000+i),notifiedUserId:uuid(1),actorId:uuid(i+2),type:i%2?'COMMENT':'LIKE',globalChatMessageId:i<4?uuid(4050):null,profileTargetId:i>=4?uuid(1):null,commentText:i%2?'Adorei sua mensagem!':null,emotion:i%2?null:'❤️'},update:{}});
 await tx.notification.upsert({where:{id:uuid(6010)},create:{id:uuid(6010),notifiedUserId:uuid(1),actorId:uuid(3),type:'MATCH',matchId:uuid(2003),profileTargetId:uuid(1)},update:{}});
 await tx.stripeSignature.upsert({where:{subscription:'sub_local_fixture'},create:{userId:uuid(29),subscription:'sub_local_fixture',priceId:'price_local_fixture',plan:'Gold',amountPaid:19.9,currency:'BRL',currentPeriodStart:Math.floor(Date.now()/1000),currentPeriodEnd:Math.floor(Date.now()/1000)+2592000,status:'active',description:'Plano fictício local',interval:'month',colorTop:'#ff2d92',colorBottom:'#fa996b',intervalCount:1},update:{}});
 for(let i=0;i<4;i++)await tx.postMessageCloudinary.upsert({where:{id:uuid(7000+i)},create:{id:uuid(7000+i),userId:uuid(i+1),image:image(i),fileName:'fixture.png',format:'png',optimizedSize:100000,typeExpirationTimer:'24h',expirationTimer:new Date(Date.now()+86400000)},update:{}});
 },{timeout:60000});
 for(const [n,viewOnce] of [[8000,false],[8001,true]])await db.message.upsert({where:{id:uuid(n)},create:{id:uuid(n),matchId:uuid(2003),userId:uuid(3),image:image(3),fileName:'fixture.png',format:'png',viewOnce},update:{}});
 await db.globalChatReaction.upsert({where:{messageId_userId_emotion:{messageId:uuid(4050),userId:uuid(2),emotion:'❤️'}},create:{messageId:uuid(4050),userId:uuid(2),emotion:'❤️'},update:{}});
 await db.globalChatMessage.upsert({where:{id:uuid(4998)},create:{id:uuid(4998),userId:uuid(2),type:'TEXT',content:'Mensagem removida de teste',deletedAt:new Date()},update:{}});
 await db.notification.upsert({where:{id:uuid(6998)},create:{id:uuid(6998),notifiedUserId:uuid(1),actorId:uuid(2),type:'LIKE',globalChatMessageId:uuid(4998),emotion:'like'},update:{}});
 await db.postMessageCloudinary.upsert({where:{id:uuid(7998)},create:{id:uuid(7998),userId:uuid(1),image:image(0),fileName:'fixture.png',format:'png',optimizedSize:10000,typeExpirationTimer:'24h',expirationTimer:new Date(Date.now()-86400000),isExpired:true},update:{}});
 for(const [slug,name,sex,avatar] of [['sophia','Sophia','FEMALE','ai-sophia.png'],['david','David','MALE','ai-david.png']])await db.aIProfile.upsert({where:{slug},create:{slug,name,sex,description:'Companhia de IA local',bio:'Uma conversa para testar o aplicativo.',age:28,personality:'SWEET',style:'FUNNY',relationship:'FRIENDSHIP',zodiac:'Libra',height:175,country:'Brasil',city:'Fortaleza',avatarUrl:'local-fixtures/'+avatar},update:{}});
 await require('../../prisma/seeds/ai/traits/traits.seed').seedTraits(db);
 await require('../../prisma/seeds/ai/profiles/sophia/sophia.seed').seedSophiaAI(db);
 const seductive=await db.aITrait.upsert({where:{key:'seductive'},create:{key:'seductive'},update:{}});
 for(const [locale,name] of [['pt','Sedutor'],['en','Seductive']])await db.aITraitTranslation.upsert({where:{traitId_locale:{traitId:seductive.id,locale}},create:{traitId:seductive.id,locale,name},update:{name}});
 await require('../../prisma/seeds/ai/profiles/sophia/david.seed').seedDavidAI(db);
 console.log('Local seed ready: 30 accounts, 55 global messages, 2 matches, notifications, comments, timeline, free/premium/legacy scenarios.');console.log('Login: antiga@datingmatch.local / completa@datingmatch.local / premium@datingmatch.local — password: DatingLocal123!');
}
seed().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());
