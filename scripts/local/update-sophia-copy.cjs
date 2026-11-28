const {configure,assertLocal}=require('./config.cjs');configure();assertLocal(process.env.DATABASE_URL);
require('ts-node/register/transpile-only');
const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
const {SOPHIA_COPY}=require('../../src/modules/ai/ai-profiles/sophia-copy');
db.aIProfile.updateMany({where:{slug:'sophia'},data:SOPHIA_COPY.pt})
 .then(r=>console.log('Updated local Sophia biography:',r.count))
 .catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());
