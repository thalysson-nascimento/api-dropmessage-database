// Separate local-only harness. Never imported by the production server.
require('./config.cjs').configure();
require('ts-node/register/transpile-only');
require('express-async-errors');
// External SDK calls fail locally rather than reaching production providers.
const https=require('node:https');https.request=https.get=()=>{throw Error('External HTTPS integrations are disabled in local fixture mode');};
const aiPath=require.resolve('../../src/lib/openAIGptMini');require.cache[aiPath]={id:aiPath,filename:aiPath,loaded:true,exports:{openAIClient:{chat:{completions:{create:async function*(){yield {choices:[{delta:{content:'Resposta fictícia local: que bom conversar com você!'}}]};}}}}}};

const path=require('node:path');const fs=require('node:fs');const express=require('express');const http=require('node:http');const cors=require('cors');
const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
// Local fixture image IDs must never be sent to Cloudinary.
const media=require('../../src/service/cloudinary.service');
const assets=path.resolve(__dirname,'../../.local-assets');fs.mkdirSync(assets,{recursive:true});
const fixtureDir=path.resolve(__dirname,'../../../app-dropmessage/src/assets/images');
const localImage=id=>id?.startsWith('local-fixtures/')?'http://127.0.0.1:3001/local/images/'+path.basename(id):null;
for(const name of ['getImageUrl','getImageAvatarAI','generateAuthenticatedImageUrl','getTemporaryAuthenticatedImageUrl']){const original=media[name];if(original)media[name]=(id,...args)=>localImage(id)||original(id,...args);}
const loggerPath=require.resolve('../../src/config/logger-loki');require.cache[loggerPath]={id:loggerPath,filename:loggerPath,loaded:true,exports:{__esModule:true,default:{info(){},warn(){},error(){},debug(){}}}};
const {GetLocationByIpService}=require('../../src/service/GetLocationByIpService');GetLocationByIpService.prototype.execute=async()=>({city:'Fortaleza',state:'Ceará',stateCode:'CE',continent:'South America',country:'Brasil',countryCode:'BR',currency:'BRL'});
const axios=require('axios').default;axios.interceptors.request.use(config=>{const u=new URL(config.url);if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External integration disabled in local fixtures');return config;});
const app=express();app.use(cors({origin:['http://127.0.0.1:4301','http://localhost:4301'],credentials:true}));app.use(express.json({limit:'8mb'}));
app.use('/local/images',express.static(assets));app.use('/local/images',express.static(fixtureDir));
app.get('/local/health',(_q,r)=>r.json({mode:'local',database:'datingmatch_local',externalServices:'mocked'}));
const {ensureAuthenticateUserAdmin:auth}=require('../../src/middlewares/ensureAuthenticateUserAdmin');
app.get('/active-subscription',auth,async(q,r)=>{const plan=await db.stripeSignature.findFirst({where:{userId:q.id_client,status:'active'}});r.json({activeSubscription:!!plan,...(plan?{data:{...plan,currentPeriodStart:plan.currentPeriodStart*1000,currentPeriodEnd:plan.currentPeriodEnd*1000}}:{})});});
// Local confirmation fixture; no automatic verification on signup or login.
// Fixed confirmation code remains available for explicit local confirmation tests.
const {CreateCodeConfirmationEmail}=require('../../src/service/createCodeConfirmationEmail');CreateCodeConfirmationEmail.prototype.codeConfirmation=async()=>console.log('Local verification code: 123456');
const stripe=require('../../src/config/stripe.config').default;stripe.customers.create=async()=>({id:'cus_local_'+require('node:crypto').randomUUID()});
app.get('/code-confirmation-email',auth,async(q,r)=>{if(String(q.query.codeConfirmationEmail)!=='123456')return r.status(422).json({message:'Código local: 123456'});await db.user.update({where:{id:q.id_client},data:{verificationTokenEmail:true}});r.json(true);});
app.patch('/resend-code-confirmation-email',auth,(_q,r)=>r.json({success:true,message:'Código fictício local: 123456'}));
app.post('/local/subscribe',auth,async(q,r)=>{const data={userId:q.id_client,priceId:'price_local_fixture',plan:'Gold',amountPaid:0,currency:'BRL',currentPeriodStart:Math.floor(Date.now()/1000),currentPeriodEnd:Math.floor(Date.now()/1000)+2592000,status:'active',description:'Assinatura fictícia local — sem cobrança',interval:'month',colorTop:'#ff2d92',colorBottom:'#ff996b',intervalCount:1};await db.stripeSignature.upsert({where:{subscription:'sub_local_'+q.id_client},create:{...data,subscription:'sub_local_'+q.id_client},update:data});r.json({activeSubscription:true,simulated:true});});
app.post('/stripe/cancel-subscripton',auth,async(q,r)=>{await db.stripeSignature.updateMany({where:{userId:q.id_client},data:{status:'canceled',cancelAtPeriodEnd:true}});r.json({simulated:true,message:'Assinatura fictícia cancelada.'});});
app.post('/local/upload',auth,async(q,r)=>{
 const {domain,metadata={},data}=q.body;
 const parsed=typeof data==='string' && /^data:image\/(jpeg|png|webp|gif|bmp|tiff|heic|heif|avif);base64,([a-z0-9+/=]+)$/i.exec(data);
 if(!parsed)return r.status(422).json({message:'Selecione um arquivo de imagem válido.'});
 const bytes=Buffer.from(parsed[2],'base64');if(!bytes.length||bytes.length>5*1024*1024)return r.status(422).json({message:'A imagem deve ter no máximo 5 MB.'});
 if(!['profile-photo','avatar','avatar-update','timeline','private-chat','global-chat'].includes(domain))return r.status(422).json({message:'Domínio inválido.'});
 if(domain==='private-chat'){const match=await db.match.findFirst({where:{id:metadata.matchId,unMatch:false,OR:[{initiatorId:q.id_client},{recipientId:q.id_client}]}});if(!match)return r.status(404).json({message:'Conversa indisponível.'});}
 const id=require('node:crypto').randomUUID(),file=id+'.'+parsed[1],image='local-fixtures/'+file;
 fs.writeFileSync(path.join(assets,file),bytes);
 if(domain==='profile-photo'){const count=await db.profilePhoto.count({where:{userId:q.id_client}});if(count>=6)return r.status(422).json({message:'Seu perfil pode ter no máximo 6 fotos.'});const photo=await db.profilePhoto.create({data:{userId:q.id_client,image,thumbnail:image,fileName:file,format:parsed[1],bytes:bytes.length,position:count}});return r.json({id:photo.id,url:localImage(image),thumbnailUrl:localImage(image)});}
 if(domain==='private-chat'){const message=await db.message.create({data:{userId:q.id_client,matchId:metadata.matchId,image,fileName:file,format:parsed[1],viewOnce:!!metadata.viewOnce},include:{user:{include:{avatar:true}}}});const result=require('../../src/modules/send-message/privateMessageSerializer').serializePrivateMessage(message);sockets.getSocketIO().to(metadata.matchId).emit('send-message',result);return r.json(result);}
 if(domain==='global-chat'){const {GlobalChatRepository}=require('../../src/modules/global-chat/globalChatRepository');const message=await new GlobalChatRepository().createMessage({userId:q.id_client,type:'IMAGE',image,fileName:file,format:parsed[1],optimizedSize:bytes.length,viewOnce:!!metadata.viewOnce,content:metadata.content});const result=require('../../src/modules/global-chat/globalChatUseCase').serializeMessage(message,q.id_client);sockets.emitGlobalChatEvent('global-chat:new-message',result);return r.json(result);}
 if(domain==='timeline'){const durations={addThirtyMin:1800,addOneHour:3600,addOneday:86400,addOneWeek:604800};const duration=durations[metadata.expirationTimer]||86400;const expirationTimer=new Date(Date.now()+duration*1000);await db.postMessageCloudinary.create({data:{userId:q.id_client,image,fileName:file,format:parsed[1],optimizedSize:bytes.length,typeExpirationTimer:metadata.expirationTimer||'24h',expirationTimer}});return r.json({sharedPostSuccess:true,showADS:false,expirationDate:expirationTimer.toISOString(),expirationTimer:metadata.expirationTimer||'24h',expirationInSeconds:duration,expirationAmount:duration/3600,expirationUnit:'hours',file:{path:localImage(image),filename:file,size:bytes.length},listActivePost:[{image:localImage(image),fileName:file,expirationTimer}]});}
 const user=await db.user.findUnique({where:{id:q.id_client}});await db.avatarCloudinary.upsert({where:{userId:q.id_client},create:{userId:q.id_client,image,thumbnail:image,fileName:file,format:parsed[1],optimizedSize:bytes.length},update:{image,thumbnail:image}});r.json({message:'Avatar local atualizado',avatarUrl:localImage(image),image:localImage(image),thumbnailUrl:localImage(image),createdAt:new Date(),user:{name:user.name,email:user.email}});
});
app.get('/stripe/list-subscription',auth,(_q,r)=>r.json([1,3,12].map(months=>({id:'price_local_'+months,name:'Gold Local',description:'Simulação local — sem cobrança',amount:1990*months,currency:'BRL',interval:'month',intervalCount:months,colorTop:'#ff2d92',colorBottom:'#ff996b',priceId:'price_local_'+months,productId:'product_local',prices:[{priceId:'price_local_'+months,currency:'BRL',unitAmount:String(19.9*months),interval:'month',intervalCount:months,logoPath:'',backgroundColor:{colorTop:'#ff2d92',colorBottom:'#ff996b'}}],metadata:{durationLabel:months+' meses',pricePerMonth:19.9,isBestValue:months===12,colorTop:'#ff2d92',colorBottom:'#ff996b'}}))));
app.post('/session/payment-intent',auth,(_q,r)=>r.status(409).json({message:'Ambiente local: nenhum pagamento real será iniciado. Use a conta premium@datingmatch.local para testar assinantes.'}));
app.post('/auth/create-account-with-google',async(q,r)=>{if(q.body.token!=='local-google-fixture')return r.status(401).json({message:'Token de simulação local inválido.'});const {AuthUserUseCase}=require('../../src/modules/account/credentials-account/useCase/authUserUseCase');r.json(await new AuthUserUseCase().execute({email:'antiga@datingmatch.local',password:'DatingLocal123!',ip:'127.0.0.1'}));});
app.post('/logger',(_q,r)=>r.json({ok:true}));
app.use(require('../../src/routes').routes);
app.use((e,_q,r,_n)=>{console.error(e.message);r.status(e.status||400).json({message:e.message});});
const server=http.createServer(app);const sockets=require('../../src/lib/socket');sockets.initializeSocket(server);
async function start(){const {client,subscriberClient}=require('../../src/lib/redis');if(!client.isOpen)await client.connect();if(!subscriberClient.isOpen)await subscriberClient.connect();server.listen(3001,'127.0.0.1',()=>console.log('Local DatingMatch API http://127.0.0.1:3001 — database datingmatch_local, Redis DB 8'));}
start().catch(e=>{console.error(e.message);process.exitCode=1});
