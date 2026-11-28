// Opt-in integration test: only the dedicated local fixture database; always rolls back.
const {configure,assertLocal}=require('../scripts/local/config.cjs');configure();assertLocal(process.env.DATABASE_URL);
require('ts-node/register/transpile-only');
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const {prismaCliente:db}=require('../src/database/prismaCliente');
const {DeleteAccountRepository}=require('../src/modules/delete-account/useCase/deleteAccountRepository');
const original=db.$transaction.bind(db);const rollback=new Error('ROLLBACK_DELETE_ACCOUNT_TEST');
(async()=>{
 try {
  await original(async tx=>{
   const create=async()=>{const id=randomUUID();return tx.user.create({data:{id,userHashPublic:id,name:'Account deletion local test',email:id+'@example.test'}})};
   const owner=await create(),other=await create(),third=await create();
   const hobby=await tx.hobby.findFirst({select:{id:true}}),ai=await tx.aIProfile.findFirst({select:{id:true}});
   assert.ok(hobby&&ai,'Seeded local hobbies and AI profiles are required');
   const ownMatch=await tx.match.create({data:{initiatorId:owner.id,recipientId:other.id}});
   const keepMatch=await tx.match.create({data:{initiatorId:other.id,recipientId:third.id}});
   await tx.reportProblem.createMany({data:[{userId:owner.id,matchId:ownMatch.id,reportProblem:'test'},{userId:other.id,matchId:ownMatch.id,reportProblem:'test'},{userId:third.id,matchId:keepMatch.id,reportProblem:'keep'}]});
   await tx.likeUser.createMany({data:[{actorId:owner.id,targetUserId:other.id},{actorId:third.id,targetUserId:owner.id},{actorId:other.id,targetUserId:third.id}]});
   await tx.userHobby.createMany({data:[{userId:owner.id,hobbyId:hobby.id},{userId:other.id,hobbyId:hobby.id}]});
   const ownConversation=await tx.aIConversation.create({data:{userId:owner.id,aiProfileId:ai.id}});
   const keepConversation=await tx.aIConversation.create({data:{userId:other.id,aiProfileId:ai.id}});
   await tx.aIMessage.create({data:{conversationId:ownConversation.id,role:'user',content:'local test'}});
   db.$transaction=async callback=>callback(tx);
   try {assert.deepEqual(await new DeleteAccountRepository().deleteAccountByUserId(owner.id),{deleted:true});}
   finally {db.$transaction=original;}
   assert.equal(await tx.user.count({where:{id:owner.id}}),0);
   assert.equal(await tx.user.count({where:{id:{in:[other.id,third.id]}}}),2);
   assert.equal(await tx.reportProblem.count({where:{matchId:ownMatch.id}}),0);
   assert.equal(await tx.reportProblem.count({where:{matchId:keepMatch.id}}),1);
   assert.equal(await tx.likeUser.count({where:{OR:[{actorId:owner.id},{targetUserId:owner.id}]}}),0);
   assert.equal(await tx.likeUser.count({where:{actorId:other.id,targetUserId:third.id}}),1);
   assert.equal(await tx.userHobby.count({where:{userId:owner.id}}),0);
   assert.equal(await tx.userHobby.count({where:{userId:other.id}}),1);
   assert.equal(await tx.aIMessage.count({where:{conversationId:ownConversation.id}}),0);
   assert.equal(await tx.aIConversation.count({where:{id:keepConversation.id}}),1);
   assert.equal(await tx.hobby.count({where:{id:hobby.id}}),1);
   assert.equal(await tx.aIProfile.count({where:{id:ai.id}}),1);
   throw rollback;
  },{timeout:30000});
 }catch(e){if(e!==rollback)throw e;console.log('PASS: real local PostgreSQL foreign keys, dependent cleanup and unrelated records preserved; transaction rolled back.');}
 finally{db.$transaction=original;await db.$disconnect();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
