// Hide only explicit fixture profiles; never use the hosted database.
const {configure,assertLocal}=require('./config.cjs');configure();assertLocal(process.env.DATABASE_URL);
const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
const restore=process.argv.includes('--restore');
db.datingProfile.updateMany({where:{user:{userHashPublic:{startsWith:'local-profile-'}}},data:{published:restore}})
 .then(result=>console.log(restore?'Restored local fixture discovery:':'Hidden local fixture profiles from discovery:',result.count))
 .catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());
