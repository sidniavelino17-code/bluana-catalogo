import {parseToken} from "../token.ts";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {handle} from "../menu.ts";
const source=readFileSync("bot.ts","utf8").slice(readFileSync("bot.ts","utf8").indexOf("const json=")).replace("export class","class");
const Queue=new Function("DurableObject","handle","parseToken",stripTypeScriptTypes(source)+"; return BotInbox;")(class {
  constructor(ctx,env){this.ctx=ctx;this.env=env;}
},handle,parseToken);
const data=new Map([["secret","test"],["active",true]]);
const storage={get:k=>data.get(k),put:(x,y)=>typeof x==="string"?data.set(x,y):Object.entries(x).forEach(([k,v])=>data.set(k,v)),getAlarm:()=>1,
 list:()=>new Map([...data].filter(([k])=>k.startsWith("q:"))),delete:keys=>keys.forEach(k=>data.delete(k))};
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
