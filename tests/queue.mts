import {parseToken} from "../token.ts";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {manage} from "../manager.ts";
import {handle} from "../menu.ts";
const source=readFileSync("bot.ts","utf8").slice(readFileSync("bot.ts","utf8").indexOf("const json=")).replace("export class","class");
const Queue=new Function("DurableObject","handle","parseToken","manage",stripTypeScriptTypes(source)+"; return BotInbox;")(class {
  constructor(ctx,env){this.ctx=ctx;this.env=env;}
},handle,parseToken,manage);
const data=new Map([["secret","test"],["active",true]]);
const storage={get:k=>data.get(k),put:(x,y)=>typeof x==="string"?data.set(x,y):Object.entries(x).forEach(([k,v])=>data.set(k,v)),getAlarm:()=>1,
 list:({prefix})=>new Map([...data].filter(([k])=>k.startsWith(prefix))),delete:keys=>keys.forEach(k=>data.delete(k))};
const bot=new Queue({storage,blockConcurrencyWhile:f=>f()},{TELEGRAM_OWNER_ID:"22"});
const send=(id,msg,key="test")=>bot.fetch(new Request("https://example.invalid/hook",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":key},body:JSON.stringify({update_id:id,message:{from:{id:22},chat:{type:"private",id:22},...msg}})}));
const page=async liveOffset=>(await bot.fetch(new Request("https://internal/catalog",{method:"POST",body:JSON.stringify({liveOffset})}))).json();
assert.equal((await send(1,{text:"Segunda"},"wrong")).status,403);
await send(1,{text:"Segunda"});
await send(2,{text:"Primícias"});
const post={forward_origin:{type:"channel",chat:{username:"cancoesIURD"},message_id:99},audio:{title:"Exemplo (BR)"}};
await send(3,post);
await send(3,post);
await send(4,{text:"Enviar letra"});
await send(5,{text:"Texto de teste"});
const batch=await page(0);
assert.equal(batch.page.items.length,2);
assert.equal(batch.page.items[0].category,"primicias");
assert.equal(batch.page.items[1].lyrics,"Texto de teste");
assert.equal((await page(2)).page.items.length,0);

assert.equal((await (await send(6,{text:"/start"})).json()).method,"sendMessage");
const original=globalThis.fetch;
try{
 bot.env.TELEGRAM_BOT_TOKEN="“123:fake”";
 const activate=async()=> (await bot.fetch(new Request("https://internal/catalog",{method:"POST",body:JSON.stringify({enable:true,liveOffset:0})}))).json();
 let url="";
 let writes=0;
 let username="Outro";
 globalThis.fetch=async(endpoint,options)=>{
   assert.equal(options.redirect,"manual");
   const method=endpoint.split("/").pop();
   if(method==="setWebhook"){writes++;url=JSON.parse(options.body).url;}
   return Response.json({ok:true,result:method==="getMe"?{username}:method==="getWebhookInfo"?{url}:true});
 };
 assert.match((await activate()).error,/outro bot/);
 username="BluanaMusicbot";
 url="https://example.org/other";
 assert.match((await activate()).error,/outro serviço/);
 assert.equal(writes,0);
 url="";
 assert.equal((await activate()).live,true);
 assert.equal(writes,1);
 assert.equal(url,"https://bluana-catalogo.sidniavelino17.workers.dev/hook");
 for(const stage of ["getMe","getWebhookInfo","setWebhook"]){
   globalThis.fetch=async(endpoint,options)=>{
     assert.equal(options.redirect,"manual");
     const method=endpoint.split("/").pop();
     if(method===stage)return new Response(null,{status:302,headers:{Location:"https://example.invalid"}});
     return Response.json({ok:true,result:method==="getMe"?{username}:{url}});
   };
   assert.match((await activate()).error,new RegExp("Redirecionamento bloqueado em "+stage));
 }
 globalThis.fetch=async()=>new Response(null,{status:401});
 assert.match((await activate()).error,/recusou/);
}finally{globalThis.fetch=original;}

for(const input of ['123:A_b-c','“123:A_b-c”','TELEGRAM_BOT_TOKEN="123:A_b-c"','bot123： A_b-c','123:A_\u200bb-c','https://api.telegram.org/bot123:A_b-c/getMe']){
 assert.equal(parseToken(input).token,'123:A_b-c');
}
for(const input of ['', '123','@Bot','https://t.me/Bot','123:fake\n321:fake','123:fake/other','123:fake?x','123:fake text']){
 const parsed=parseToken(input);
 assert.equal(parsed.token,'');
 assert.ok(parsed.error && !parsed.error.includes('fake'));
}

const job=async(action,id)=>bot.fetch(new Request("https://internal/catalog",{method:"POST",body:JSON.stringify({action,id})}));
const file={file_id:"private",file_unique_id:"sample",file_size:4,file_name:"Exemplo (F).mp3"};
await send(10,{audio:file,forward_origin:{type:"user"}});
await send(11,{audio:{...file,file_size:30000000}});
await send(12,{audio:file,from:{id:99}});
assert.equal((await (await job("peek")).json()).empty,true);
await send(13,{audio:file});
assert.match((await (await send(14,{text:"📂 Fila"})).json()).text,/1 arquivo/);
const info=await (await job("peek")).json();
assert.equal(info.part,"F");
assert.equal(info.fileId,undefined);
assert.equal((await page(2)).pendingAudio,true);
try{
 globalThis.fetch=async url=>url.endsWith("/getFile")?Response.json({ok:true,result:{...file,file_path:"music/file_1.mp3"}}):new Response("test");
 assert.equal(await (await job("audio",info.id)).text(),"test");
 let calls=0;
 globalThis.fetch=async url=>{
  calls++;
  if(calls===1)return new Response(null,{status:503});
  return url.endsWith("/getFile")?Response.json({ok:true,result:{file_unique_id:file.file_unique_id,file_path:"documents/test/file.1.mp3"}}):new Response("test");
 };
 assert.equal(await (await job("audio",info.id)).text(),"test");
 assert.equal(calls,3);
 for(const invalid of [{file_unique_id:"wrong"},{file_size:99},{file_path:"music/../bad"}]){
  globalThis.fetch=async()=>Response.json({ok:true,result:{...file,file_path:"music/file_1.mp3",...invalid}});
  assert.equal((await (await job("audio",info.id)).json()).code,"metadata");
 }
 globalThis.fetch=async()=>new Response(null,{status:429});
 assert.equal((await (await job("audio",info.id)).json()).code,"retry");
 assert.equal((await (await job("peek")).json()).id,info.id);
 await job("done","999");
 assert.equal((await page(2)).pendingAudio,true);
 await job("done",info.id);
 assert.equal((await page(2)).pendingAudio,false);
}finally{globalThis.fetch=original;}

assert.match((await (await send(15,{text:"/fila"})).json()).text,/Nenhum áudio pendente/);

const studio=async body=>(await bot.fetch(new Request("https://internal/catalog",{method:"POST",body:JSON.stringify(body)}))).json();
const answer=async(id,text)=>(await (await send(id,{text})).json()).text;
assert.match(await answer(16,"Meu painel"),/Exemplo/);
assert.match((await (await send(17,{audio:file})).json()).text,/Já recebido/);
await studio({action:"studio",library:{total:2,incomplete:1,silent:1,tracks:[{id:"one",title:"Teste",meetings:["prosperidade"],category:"inicio",parts:["P"]},{id:"two",title:"Sem",meetings:["prosperidade"],category:"clamor",parts:[]}]}});
await answer(18,"Segunda");await answer(19,"Início");
assert.match(await answer(20,"Montar roteiro"),/Sem áudio/);
await answer(21,"Confirmar roteiro");
assert.deepEqual(data.get("confirmed").ids,["one"]);
await studio({action:"applied",id:"21",count:1});
assert.equal(data.get("confirmed"),null);
assert.match(await answer(22,"Conferir versões"),/Sem confirmação/);

await studio({action:"studio",library:{key:"b",tracks:[{id:"one",title:"Canção",artist:"André",category:"inicio",meetings:["prosperidade"],parts:["P"],version:"t"}]}});
await answer(23,"Pesquisar");assert.match(await answer(24,"andre"),/Canção/);
await answer(25,"Abrir 1");await answer(26,"Favoritar");
assert.match(await answer(27,"Favoritos"),/Canção/);
await answer(28,"Abrir 1");await answer(29,"Editar título");await answer(30,"Novo");
assert.ok(!data.get("edit"));await answer(31,"Salvar alteração");
assert.equal(data.get("edit").title,"Novo");
await studio({action:"edited",id:"31",count:1});
assert.equal(data.get("edit"),null);
await send(32,{audio:{...file,file_unique_id:"other"}});
await answer(33,"Desfazer envio");await answer(34,"Confirmar retirada");
assert.equal(data.has("a:32"),false);
await send(35,{audio:{...file,file_unique_id:"another"}});
await job("peek");
assert.match(await answer(36,"Desfazer envio"),/processamento/);

assert.match(await answer(37,"/fila"),/em cadastro/);
await studio({action:"studio",library:{key:"new",tracks:[{id:"one",title:"Novo",category:"inicio",meetings:["prosperidade","fju"],parts:["P"],version:"v2"}]}});
await answer(38,"Favoritos");await answer(39,"Abrir 1");
await answer(40,"Editar reunião");await answer(41,"Quarta");
assert.match(await answer(42,"Busca"),/Quarta/);
assert.equal(data.get("edit"),null);
await answer(43,"Salvar alteração");
assert.deepEqual(data.get("edit").meetings,["estudo-palavra","fju"]);
assert.equal(data.get("edit").category,"busca");
await studio({action:"edited",id:"43",count:0});
assert.match(await answer(44,"Meu painel"),/Revise/);
