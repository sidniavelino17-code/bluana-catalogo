import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {handle} from "../menu.ts";
const source=readFileSync("bot.ts","utf8").slice(readFileSync("bot.ts","utf8").indexOf("const json=")).replace("export class","class");
const Queue=new Function("DurableObject","handle",stripTypeScriptTypes(source)+"; return BotInbox;")(class {
  constructor(ctx,env){this.ctx=ctx;this.env=env;}
},handle);
const data=new Map([["secret","test"],["active",true]]);
const storage={get:k=>data.get(k),put:x=>Object.entries(x).forEach(([k,v])=>data.set(k,v)),getAlarm:()=>1,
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
