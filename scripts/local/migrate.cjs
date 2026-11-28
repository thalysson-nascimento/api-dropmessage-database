const {configure,assertLocal}=require('./config.cjs');configure();assertLocal(process.env.DATABASE_URL);
const {spawnSync}=require('node:child_process');const result=spawnSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:process.env,stdio:'inherit'});process.exitCode=result.status??1;
