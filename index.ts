export {BotInbox} from "./bot.ts";
import {catalogPage,type Update} from "./catalog.ts";

const reply=(value:unknown)=>Response.json(value,{headers:{"Cache-Control":"no-store"}});
const fail=(error:string)=>reply({error});

type Env = {INBOX:DurableObjectNamespace;BLUANA_OWNER_ID?:string; TELEGRAM_OWNER_ID?:string; TELEGRAM_BOT_TOKEN?:string};
export default {
 async fetch(req:Request,env:Env){
  const path=new URL(req.url).pathname;
  if(path==="/health" && req.method==="GET") return reply({service:"bluana-catalogo",version:1,authRevision:3,catalogRevision:5});
  const box=()=>env.INBOX.get(env.INBOX.idFromName(env.BLUANA_OWNER_ID!.trim()+":"+env.TELEGRAM_OWNER_ID!.trim()));
  if(path==="/hook" && req.method==="POST" && env.BLUANA_OWNER_ID && env.TELEGRAM_OWNER_ID && req.headers.has("X-Telegram-Bot-Api-Secret-Token"))
    return box().fetch(req);
  if(path!=="/catalog") return new Response(null,{status:404});
  if(req.method!=="POST") return new Response(null,{status:405});
  const authorization=req.headers.get("Authorization");
  if(!authorization?.startsWith("Bearer ")) return new Response(null,{status:401});
  const account=env.BLUANA_OWNER_ID?.trim();
  if(!account) return fail("BLUANA_OWNER_ID ausente nos segredos deste projeto.");
  try {
    const auth=await fetch("https://bluanajornadacomdeus.lovable.app/api/catalog-session",{
      method:"POST",headers:{authorization,accept:"application/json"},redirect:"manual",signal:AbortSignal.timeout(10000)
    });
    if(auth.status===401) return fail("Sessão inválida. Entre novamente no BluAna.");
    if(auth.status===404 || auth.status===405 || !auth.headers.get("content-type")?.includes("application/json"))
      return fail("A rota de sessão do catálogo ainda não está disponível. Confira a publicação do BluAna.");
    if(!auth.ok) return fail("O BluAna não conseguiu validar a sessão. Tente novamente.");
    const user=await auth.json() as {id?:string};
    if(!user.id || user.id!==account) return fail("Conta diferente de BLUANA_OWNER_ID. Confira o ID em Configuração privada.");
  } catch {return fail("A Cloudflare não alcançou o servidor do BluAna para validar a sessão.");}
  const owner=env.TELEGRAM_OWNER_ID?.trim();
  const token=env.TELEGRAM_BOT_TOKEN?.trim().replace(/^bot(?=\d+:)/i,"");
  if(!owner || !/^[1-9]\d+$/.test(owner)) return fail("Revise TELEGRAM_OWNER_ID. Use apenas os números do seu ID pessoal.");
  if(!token) return fail("TELEGRAM_BOT_TOKEN ausente nos segredos deste projeto.");
  const input=await req.json().catch(()=>null) as {offset?:number}|null;
  const offset=input?.offset;
  if(typeof offset!=="number" || !Number.isInteger(offset) || offset<0 || offset>2147483647) return fail("Posição de sincronização inválida.");
  if(!/^[1-9]\d*:[A-Za-z0-9_-]+$/.test(token))
    return fail("TELEGRAM_BOT_TOKEN está em formato inválido. Confira o segredo na Cloudflare sem incluir aspas, link ou espaços.");
  const interactive=await box().fetch("https://internal/catalog",{method:"POST",body:JSON.stringify(input)});
  const result=await interactive.json() as {inactive?:boolean};
  if(!result.inactive)return reply(result);
  const params=new URLSearchParams({
    offset:String(offset),limit:"100",timeout:"0",allowed_updates:JSON.stringify(["message"])
  });
  for(let attempt=0;attempt<2;attempt++){
    const signal=AbortSignal.timeout(5500);
    let response:Response;
    try {
      response=await fetch("https://api.telegram.org/bot"+token+"/getUpdates",{
        method:"POST",redirect:"manual",signal,
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body:params.toString(),
      });
    } catch {
      if(!attempt) continue;
      return fail(signal.aborted?"O Telegram demorou a responder. Tente novamente em um minuto.":"A Cloudflare não conseguiu abrir a conexão com o Telegram (rede).");
    }
    if(response.status>=500 && !attempt) continue;
    const body=await response.json().catch(()=>null) as {
      ok?:boolean;result?:Update[];error_code?:number;parameters?:{retry_after?:number}
    }|null;
    const code=response.ok ? body?.error_code : response.status;
    if(code===429){
      const seconds=body?.parameters?.retry_after;
      return fail("Limite do Telegram. Aguarde "+(typeof seconds==="number" && seconds>0?Math.ceil(seconds)+" segundos":"um minuto")+" antes de sincronizar.");
    }
    if(code===409) return fail("O bot está usando webhook ou outra sincronização. Confira se ele é exclusivo do BluAna.");
    if(code===401 || code===404) return fail("O Telegram recusou o token. Confira TELEGRAM_BOT_TOKEN na Cloudflare.");
    if(code===403) return fail("Acesso ao Telegram recusado (403).");
    if(code===400) return fail("O Telegram rejeitou os parâmetros da consulta (400).");
    if(!response.ok) return fail("O Telegram retornou HTTP "+response.status+". Tente mais tarde.");
    if(!body?.ok || !Array.isArray(body.result)) return fail("Resposta inesperada do Telegram. Não foi possível ler a lista de mensagens.");
    try {
      return reply({page:catalogPage(body.result,owner),more:body.result.length===100});
    } catch {return fail("A lista chegou, mas não foi possível organizar as mensagens no catálogo.");}
  }
  return fail("O Telegram não respondeu.");
 }
};
