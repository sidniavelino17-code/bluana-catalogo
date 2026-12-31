import {manage} from "./manager.ts";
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
    let reply=result.text;
    const recent=await db.get<any[]>("recent")||[];
    const library=await db.get<any>("library");
    const tracks:any[]=library?.tracks||[];
    const waiting=await db.list<any>({prefix:"a:",limit:101});
    const queued=[...waiting.values()];
    const pending=(waiting.size>100?"100+":waiting.size)+" arquivo(s) na fila";
    const titleKey=(title:string)=>title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
    if(result.manage){
      const session=await db.get<any>("session")||{};
      const favorites=await db.get<string[]>("favorites")||[];
      const last=await db.get<string>("lastSend");
      const item=last?await db.get<any>(last):undefined;
      const available=item&&!item.started&&(!item.seq||item.seq>(await db.get<number>("shown")||0));
      const view=manage(result.manage,{session,favorites,tracks,pending:!!await db.get("edit"),receipt:await db.get<string>("editReceipt"),last:available?{key:last!,title:item.title||item.event?.title}:undefined});
      reply=view.text;result.keys=view.keys;state.mode=view.mode;
      changes.session=session;changes.favorites=favorites;
      if(view.edit){changes.edit={...view.edit,request:String(u.update_id)};changes.editReceipt="Alteração pendente.";}
      if(view.undo){await db.delete([view.undo]);changes.lastSend=null;delete state.last;}
    }
    if(result.studio){
      const preview=await db.get<any>("preview");
      const confirmed=await db.get<any>("confirmed");
      const age=library?Math.floor((Date.now()-library.time)/60000):999;
      const refresh="Abra a Biblioteca do BluAna e sincronize para atualizar os dados.";
      if(result.studio==="panel"){
        reply+="\n"+(await db.get("editReceipt")||"")+"\n"+pending+" · "+recent.length+" confirmações recentes";
        if(library)reply+="\n"+library.total+" cadastros · "+library.silent+" sem áudio\n"+library.incomplete+" sem uma das três faixas básicas\nAtualizado há "+age+" min"+(library.total>tracks.length?" · sugestões limitadas às últimas "+tracks.length:"");
        else reply+="\n"+refresh;
        if(recent.length)reply+="\n\n"+recent.slice(0,4).map(x=>"✓ "+x.title+" · "+x.part).join("\n");
        if(confirmed)reply+="\nRoteiro aguardando sincronização.";
        else if(await db.get("receipt"))reply+="\n"+await db.get("receipt");
      }else if(result.studio==="versions"){
        const names=[...new Set([state.last,...queued.map(x=>x.title),...recent.map(x=>x.title),...tracks.map(x=>x.title)].filter(Boolean).map(titleKey))].slice(0,6);
        if(!names.length)reply+="\n"+refresh;
        for(const name of names){
          const rows=tracks.filter(x=>titleKey(x.title)===name);
          const files=recent.filter(x=>titleKey(x.title)===name);
          const wait=queued.filter(x=>titleKey(x.title)===name);
          const all=[...files,...rows,...wait];
          const codes=new Set(files.map(x=>x.part));
          for(const row of rows)for(const code of row.parts||[])codes.add(code);
          reply+="\n\n"+(all[0]?.title||name)+"\n✅ Confirmadas · "+([...codes].join(", ")||"nenhuma");
          const missing=["P","PR","F","B","BR"].filter(k=>!codes.has(k));
          if(missing.length)reply+="\n❌ Sem confirmação · "+missing.join(", ");
          if(wait.length)reply+="\nNa fila · "+wait.map(x=>x.part).slice(0,8).join(", ");
          if(rows.some(x=>x.lyrics))reply+=" · Letra ✓";
        }
      }else if(result.studio==="cancel"){
        changes.preview=null;reply=confirmed?"Já confirmado. Abra a Biblioteca para sincronizar.":"Prévia descartada.";
      }else if(confirmed)reply="Há um roteiro confirmado. Abra a Biblioteca para concluir.";
      else if(!library||age>60)reply=refresh;
      else if(result.studio==="confirm"){
        if(!preview?.ids?.length||Date.now()-preview.time>1800000)reply="Gere uma nova prévia do roteiro.";
        else{
          changes.confirmed={meeting:preview.plan.meeting,ids:preview.ids,id:String(u.update_id)};
          changes.preview=null;reply="✅ Roteiro confirmado. Abra a Biblioteca para acrescentar as faixas sem apagar o roteiro atual.";
        }
      }else{
        const plan=result.plan||preview?.plan;
        if(!plan)reply="Escolha Preparar reunião de hoje.";
        else{
          const turn=result.plan?0:(preview.turn||0)+1;
          const ids:string[]=[];
          reply="📋 "+plan.day+" · sugestão";
          for(const step of plan.steps){
            const candidates=tracks.filter(x=>x.meetings.includes(plan.meeting)&&x.category===step.key);
            const ready=candidates.filter(x=>x.parts.length&&!ids.includes(x.id));
            const pick=ready[turn%ready.length];
            if(pick)ids.push(pick.id);
            reply+="\n"+step.label+" · "+(pick?pick.title:candidates.length?"⚠ Sem áudio":"— Sem música");
          }
          changes.preview={plan,turn,ids,time:Date.now()};
          result.keys=ids.length?["Confirmar roteiro","Outra sugestão","Cancelar roteiro","🏠 Menu"]:["🎯 Escolher dia","🏠 Menu"];
        }
      }
    }
    if(result.upload){
      const x=result.upload;
      if([...queued,...recent].some(r=>r.unique===x.unique&&r.meeting===x.meeting&&r.part===x.part)){
        reply="Já recebido · "+x.title+" ("+x.part+"). "+pending;
      }else{
      if(tracks.some(r=>titleKey(r.title)===titleKey(x.title)&&r.meetings.includes(x.meeting)))reply+="\nTítulo já existe. A versão será conferida no cadastro.";
      reply+="\nFila · "+(waiting.size>=100?"100+":waiting.size+1);
      const id=String(u.update_id);
      changes.lastSend="a:"+id;
      changes["a:"+id]={...result.upload,id,time:Date.now()};
      if(!await db.getAlarm())await db.setAlarm(Date.now()+86400000);
    }
    }
    if(result.card || result.lyrics){
      const seq=(await db.get<number>("seq")||0)+1;
      const event=result.card||{title:result.title,lyrics:result.lyrics,link:""};
      changes.seq=seq;
      changes.lastSend="q:"+String(seq).padStart(12,"0");
      changes["q:"+String(seq).padStart(12,"0")]={seq,event,time:Date.now()};
      if(!await db.getAlarm()) await db.setAlarm(Date.now()+86400000);
    }
    await db.put(changes);
    if(result.queue){
      const waiting=await db.list({prefix:"a:",limit:101});
      reply+="\n"+(waiting.size>100?"Mais de 100":waiting.size)+" arquivo(s) aguardando cadastro.\n"+(waiting.size?"Abra a Biblioteca para sincronizar.":"Nenhum áudio pendente.");
    }
    if(result.queue){
      reply+=queued.slice(0,8).map((x,i)=>"\n"+(i+1)+". "+x.title+" · "+x.part+" · "+(x.started?"em cadastro ou aguardando nova tentativa":"aguardando")).join("");
      if(recent.length)reply+="\n\nÚltimos cadastros"+recent.slice(0,4).map(x=>"\n✅ "+x.title+" · "+x.part).join("");
      result.keys=["Desfazer envio","Meu painel","🏠 Menu"];
    }
    const keyboard:string[][]=[];
    const width=result.keys.includes("Domingo")||result.keys.includes("Mais etapas")?3:2;
    result.keys.forEach((k,i)=>{if(i%width===0)keyboard.push([]);keyboard.at(-1)!.push(k);});
    return json({method:"sendMessage",chat_id:this.env.TELEGRAM_OWNER_ID.trim(),text:reply.slice(0,3900),reply_markup:{keyboard,resize_keyboard:true,is_persistent:true}});
   });
  }
  const input=await req.json() as {enable?:boolean;liveOffset?:number;action?:string;id?:string;library?:any;count?:number};
  if(input.action==="studio"){
    const library=input.library;
    if(!Array.isArray(library?.tracks)||JSON.stringify(library).length>90000||!library.tracks.every((x:any)=>typeof x?.title==="string"&&Array.isArray(x.meetings)&&Array.isArray(x.parts)))return json({error:"Dados inválidos."});
    const old=await db.get<any>("library");
    if(!old||old.key!==library.key||Date.now()-old.time>300000)await db.put("library",{...library,time:Date.now()});
    return json({plan:await db.get("confirmed")||null,edit:await db.get("edit")||null});
  }
  if(input.action==="edited"){
    const edit=await db.get<any>("edit");
    if(edit&&input.id===edit.request){
      const lib=await db.get<any>("library");
      if(lib){lib.key="";if(input.count===1){const song=lib.tracks.find((t:any)=>t.id===edit.id);if(song){for(const k of ["title","category","meetings"])if(edit[k])song[k]=edit[k];song.version="";}}await db.put("library",lib);}
      await db.put({edit:null,editReceipt:input.count===1?"Última alteração salva.":"A música mudou. Revise a ficha antes de editar novamente."});
    }
    return json({done:true});
  }
  if(input.action==="applied"){
    const plan=await db.get<any>("confirmed");
    if(plan&&input.id===plan.id)await db.put({confirmed:null,receipt:"Roteiro sincronizado · "+Number(input.count||0)+" novas faixas."});
    return json({done:true});
  }
  if(input.action){
   const rows=await db.list<any>({prefix:"a:",limit:1});
   const entry=rows.values().next().value;
   if(!entry)return json({empty:true});
   const {fileId,...info}=entry;
   if(input.action==="peek"){await db.put("a:"+entry.id,{...entry,started:true});return json(info);}
   if(input.id!==entry.id)return json({error:"Fila alterada.",code:"changed"});
   if(input.action==="done"){
     const recent=await db.get<any[]>("recent")||[];
     const {unique,title,meeting,part}=entry;
     await db.put("recent",[{unique,title,meeting,part},...recent.filter(r=>r.unique!==unique||r.meeting!==meeting)].slice(0,80));
     await db.delete(["a:"+entry.id]);
     const remaining=await db.list({prefix:"a:",limit:1});
     const {token}=parseToken(this.env.TELEGRAM_BOT_TOKEN);
     if(!remaining.size&&token&&this.ctx.waitUntil){
       const notice="✅ Cadastro confirmado · "+title+" ("+part+")\nFila concluída. Consulte Meu painel.";
       this.ctx.waitUntil(fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",redirect:"manual",signal:AbortSignal.timeout(5000),headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:this.env.TELEGRAM_OWNER_ID.trim(),text:notice})}).catch(()=>{}));
     }
     return json({done:true});
   }
   if(input.action!=="audio")return json({error:"Ação inválida."});
   const {token}=parseToken(this.env.TELEGRAM_BOT_TOKEN);
   const failure=(code:string)=>json({error:"Arquivo indisponível.",code});
   if(!fileId||!token)return failure("file");
   let stage="retry";
   try{
    for(let attempt=0;attempt<2;attempt++){
     stage="retry";
     const r=await fetch("https://api.telegram.org/bot"+token+"/getFile",{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify({file_id:fileId}),signal:AbortSignal.timeout(10000)});
     if(r.status===429)return failure("retry");
     if(r.status>=500&&attempt===0)continue;
     if(!r.ok)return failure(r.status>=500?"retry":"file");
     const meta=await r.json() as any;
     if(!meta.ok)return failure("file");
     const path=meta.result?.file_path;
     if(meta.result?.file_unique_id!==entry.unique||
        (meta.result.file_size!=null&&meta.result.file_size!==entry.size)||
        !Number.isSafeInteger(entry.size)||entry.size<1||entry.size>20*1024*1024||
        typeof path!=="string"||path.length>512||
        !/^(?:music|documents|audio)\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/.test(path))return failure("metadata");
     stage="stream";
     const audio=await fetch("https://api.telegram.org/file/bot"+token+"/"+path,{redirect:"manual",signal:AbortSignal.timeout(30000)});
     if(audio.status===429)return failure("retry");
     if((audio.status===404||audio.status>=500)&&attempt===0)continue;
     if(!audio.ok||!audio.body)return failure("stream");
     return new Response(audio.body,{headers:{"Content-Type":"application/octet-stream","Cache-Control":"no-store"}});
    }
    return failure("retry");
   }catch{return failure(stage);}
  }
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
  if(rows.length)await db.put("shown",Math.max(await db.get<number>("shown")||0,rows.at(-1)!.seq));
  return json({live:true,pendingAudio:(await db.list({prefix:"a:",limit:1})).size>0,page:{items:rows.map(x=>x.event),offset:rows.at(-1)?.seq||offset},more:rows.length===50});
 }
 async alarm(){
  const db=this.ctx.storage;
  for(const prefix of ["a:","q:"]){
  const rows=await db.list<{time:number}>({prefix,limit:500});
  const expired=[...rows].filter(([,x])=>x.time<Date.now()-7*86400000).map(([k])=>k);
  if(expired.length)await db.delete(expired);
  if(rows.size)await db.setAlarm(Date.now()+(expired.length===500?60000:86400000));
  }
 }
}
