// Explicit reset of the dedicated disposable local database only.
const {configure,assertLocal}=require('./config.cjs');configure();assertLocal(process.env.DATABASE_URL);
const {spawnSync}=require('node:child_process');const r=spawnSync(process.execPath,['node_modules/prisma/build/index.js','migrate','reset','--force','--skip-seed'],{env:process.env,stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);
const seed=spawnSync(process.execPath,['scripts/local/seed.cjs'],{env:process.env,stdio:'inherit'});process.exitCode=seed.status??1;
