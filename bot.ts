import {parseToken} from "./token.ts";
import {DurableObject} from "cloudflare:workers";
import {handle,type Card} from "./menu.ts";
import type {Update} from "./catalog.ts";

const json=(data:unknown)=>Response.json(data,{headers:{"Cache-Control":"no-store"}});
type Env={TELEGRAM_OWNER_ID:string;BLUANA_OWNER_ID:string;TELEGRAM_BOT_TOKEN:string};
export class BotInbox extends DurableObject<Env>{
 async fetch(req:Request){
  const db=this.ctx.storage;
  const path=new URL(req.url).pathname;
  const secret=await db.get<string>("secret");
  if(path==="/hook"){
   if(!secret || req.headers.get("X-Telegram-Bot-Api-Secret-Token")!==secret) return new Response(null,{status:403});
   const u=await req.json() as Update;
   if(!Number.isSafeInteger(u.update_id)) return new Response(null,{status:400});
   return this.ctx.blockConcurrencyWhile(async()=>{
    if(await db.get("lastId")===u.update_id) return new Response("OK");
    const state=await db.get<Parameters<typeof handle>[1]>("state")||{};
    const result=handle(u,state,this.env.TELEGRAM_OWNER_ID.trim());
    if(!result) return new Response("OK");
    const changes:Record<string,unknown>={state,lastId:u.update_id};
    if(result.card || result.lyrics){
      const seq=(await db.get<number>("seq")||0)+1;
      const event=result.card||{title:result.title,lyrics:result.lyrics,link:""};
      changes.seq=seq;
      changes["q:"+String(seq).padStart(12,"0")]={seq,event,time:Date.now()};
      if(!await db.getAlarm()) await db.setAlarm(Date.now()+86400000);
    }
    await db.put(changes);
    const keyboard:string[][]=[];
    result.keys.forEach((k,i)=>{if(i%2===0)keyboard.push([]);keyboard.at(-1)!.push(k);});
    return json({method:"sendMessage",chat_id:this.env.TELEGRAM_OWNER_ID.trim(),text:result.text,reply_markup:{keyboard,resize_keyboard:true,is_persistent:true}});
   });
  }
  const input=await req.json() as {enable?:boolean;liveOffset?:number};
  if(input.enable===true){
   const {token,error}=parseToken(this.env.TELEGRAM_BOT_TOKEN);
   if(!token)return json({error});
   const hook="https://bluana-catalogo.sidniavelino17.workers.dev/hook";
   let stage="";
   let status=0;
   const call=async(method:string,data:object)=>{
     stage=method;
     status=0;
     const signal=AbortSignal.timeout(3000);
     let res:Response;
     try{res=await fetch("https://api.telegram.org/bot"+token+"/"+method,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),redirect:"manual",signal});
     }catch{
       status=signal.aborted?-1:0;
       throw Error();
     }
     status=res.status;
     if(!res.ok) throw Error();
     const body=await res.json() as {ok:boolean;result:any};
     if(!body.ok) throw Error();
     return body.result;
   };
   try{
    const me=await call("getMe",{});
    if(me?.username?.toLowerCase()!=="bluanamusicbot")return json({error:"O token configurado pertence a outro bot. Confira @BluanaMusicbot na Cloudflare."});
    const info=await call("getWebhookInfo",{});
    if(info.url && info.url!==hook) return json({error:"Este bot já está ligado a outro serviço. Use um bot exclusivo."});
    const value=secret||crypto.randomUUID();
    await db.put("secret",value);
    const accepted=await call("setWebhook",{url:hook,secret_token:value,max_connections:1,allowed_updates:["message"],drop_pending_updates:false});
    if(accepted!==true || (await call("getWebhookInfo",{}))?.url!==hook)
      return json({error:"O Telegram não confirmou o endereço do BluAna. Toque em reativar."});
    await db.put("active",true);
   }catch{
    if(status===-1)return json({error:"O Telegram demorou mais de 3 segundos em "+stage+". Tente novamente."});
    if(status>=300 && status<400)return json({error:"Redirecionamento bloqueado em "+stage+"."});
    if(status===401 || status===404)return json({error:"Telegram recusou o token. Confira TELEGRAM_BOT_TOKEN na Cloudflare."});
    if(status===429)return json({error:"Telegram pediu uma pausa. Aguarde um minuto e tente novamente."});
    return json({error:"Falha em "+stage+(status?" (HTTP "+status+")":" por falha de conexão")+". Tente novamente."});
   }
  }
  if(!await db.get("active"))return json({inactive:true});
  if(input.liveOffset===undefined)return json({error:"Atualize o BluAna para receber o catálogo interativo."});
  const offset=input.liveOffset;
  if(!Number.isSafeInteger(offset)||offset<0)return json({error:"Posição inválida."});
  const events=await db.list<{seq:number;event:Card}>({prefix:"q:",limit:100});
  const remove=[...events].filter(([,x])=>x.seq<=offset).map(([k])=>k);
  if(remove.length)await db.delete(remove);
  const next=await db.list<{seq:number;event:Card}>({prefix:"q:",limit:50});
  const rows=[...next.values()].filter(x=>x.seq>offset);
  return json({live:true,page:{items:rows.map(x=>x.event),offset:rows.at(-1)?.seq||offset},more:rows.length===50});
 }
 async alarm(){
  const db=this.ctx.storage;
  const rows=await db.list<{time:number}>({prefix:"q:",limit:500});
  const expired=[...rows].filter(([,x])=>x.time<Date.now()-7*86400000).map(([k])=>k);
  if(expired.length)await db.delete(expired);
  if(rows.size)await db.setAlarm(Date.now()+(expired.length===500?60000:86400000));
 }
}
