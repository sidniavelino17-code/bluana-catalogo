import {identify,normalize,parts} from "./parts.ts";
import {catalogPage,type Update} from "./catalog.ts";

const days=["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo","FJU","Especiais"];
const meetings=["prosperidade","corrente-70","estudo-palavra","terapia-amor","ponto-luz","jejum-coletivo","reuniao-familia","fju","especiais"];
const stages:Record<string,string>={Início:"inicio",Clamor:"clamor",Primícias:"primicias",Entrega:"entrega","Pós-palestra":"pos-palestra",Corinhos:"corinhos",Busca:"busca","Pós-busca":"pos-busca",Família:"familia",Casais:"familia-casais",Milagre:"milagre",Agitação:"fju-agitacao",Fundo:"fundos",Encerramento:"encerramento",Adoração:"adoracao",Louvor:"louvor",Ceia:"ceia",Oração:"oracao",Guerra:"guerra",Apelo:"apelo","Fogueira Santa":"fogueira-santa"};
const choices=[
 "Início|Clamor|Primícias|Entrega|Pós-palestra","Início|Corinhos|Entrega","Início|Primícias|Busca|Pós-busca",
 "Início|Casais|Primícias|Busca","Início|Corinhos|Primícias|Entrega","Início|Primícias|Entrega",
 "Início|Milagre|Família|Primícias|Fogueira Santa|Busca|Pós-busca","Início|Agitação|Busca","Início|Primícias|Entrega|Busca"
];
type State={day?:number;meeting?:string;category?:string;last?:string;writing?:boolean};
export type Card={link:string;title:string;meeting?:string;category?:string;lyrics?:string;part?:string;artist?:string};
export function handle(u:Update,s:State,owner:string){
 const msg=u.message as (NonNullable<Update["message"]>&{audio?:{performer?:string;title?:string;file_name?:string}})|undefined;
 if(!msg || msg.chat?.type!=="private" || String(msg.chat.id)!==owner || String(msg.from?.id)!==owner) return;
 const text=msg.text?.trim()||"";
 const menu=[...days,"Automático","Enviar letra","Finalizar"];
 const day=days.indexOf(text);
 if(day>=0){
   s.day=day;s.writing=false;
   return {text:"Escolha a etapa de "+text+". O destino vale para as próximas publicações.",keys:[...choices[day]!.split("|"),"Fundo","Oração","Adoração","Louvor","Guerra","Ceia","Apelo","Encerramento","Menu"]};
 }
 if(text==="Automático" || text==="Finalizar"){
   delete s.day;delete s.meeting;delete s.category;delete s.last;s.writing=false;
   return {text:"Destino contínuo encerrado. Modo automático.",keys:menu};
 }
 if(["/start","/menu","Menu"].includes(text)){
   delete s.day;s.writing=false;
   return {text:"Escolha o dia e a etapa. Envie seus arquivos de áudio diretamente (até 20 MB) para cadastrar na Biblioteca. Encaminhamentos e links vão para o catálogo. Use Enviar letra depois da faixa.",keys:menu};
 }
 if(s.day!==undefined && Object.hasOwn(stages,text)){
   const d=s.day;
   s.meeting=meetings[d];s.category=stages[text];
   if(d===7 && ["inicio","busca"].includes(s.category!)) s.category="fju-"+s.category;
   delete s.day;delete s.last;
   return {text:days[d]+" · "+text+" até trocar o destino ou finalizar.",keys:menu};
 }
 if(text==="Enviar letra" || text==="/letra"){
   s.writing=!!s.last;
   return {text:s.last?"Cole a letra de "+s.last+" em uma mensagem. Use Menu para cancelar.":"Encaminhe primeiro a publicação da música.",keys:["Menu"]};
 }
 const direct=msg as typeof msg & {via_bot?:unknown;document?:Upload;audio?:Upload};
 type Upload={file_id:string;file_unique_id:string;file_size?:number;file_name?:string;mime_type?:string;title?:string;performer?:string};
 const file=direct.audio||direct.document;
 if(file && !msg.forward_origin && !direct.via_bot && !text){
   const ext=file.file_name?.split(".").pop()?.toLowerCase()||({ "audio/mpeg":"mp3","audio/mp4":"m4a" } as Record<string,string>)[file.mime_type||""];
   if(!file.file_id||!file.file_unique_id||!ext||!["mp3","m4a","wav","ogg","aac","opus","flac","webm"].includes(ext)||!file.file_size||file.file_size>20*1024*1024)
     return {text:"Envie um arquivo de áudio de até 20 MB, como MP3 ou M4A.",keys:menu};
   const caption=msg.caption?.trim()||"";
   const parsed=identify(file.title||file.file_name||"Áudio",caption);
   const title=parsed.title.slice(0,180)||"Áudio";
   const lines=caption.split("\n");
   if(normalize(identify(lines[0]||"").title)===parsed.id)lines.shift();
   if(file.performer&&normalize(lines[0]||"")===normalize(file.performer))lines.shift();
   s.last=title;s.writing=false;
   const upload={title,artist:file.performer?.slice(0,100)||"",lyrics:lines.length>1?lines.join("\n").slice(0,6000):"",part:parsed.part||"V",meeting:s.meeting||"especiais",category:s.category||"",ext,size:file.file_size,fileId:file.file_id,unique:file.file_unique_id};
   return {upload,text:title+" · Na fila para cadastro"+(s.meeting?"":" em Reuniões especiais")+". Abra a Biblioteca do BluAna para concluir.",keys:menu};
 }
 const item=catalogPage([u],owner).items[0];
 if(item){
   const caption=msg.caption?.trim()||"";
   const parsed=identify(msg.audio?.title||msg.audio?.file_name||item.title,caption);
   const lines=caption.split("\n");
   if(normalize(identify(lines[0]||"").title)===parsed.id) lines.shift();
   if(msg.audio?.performer && normalize(lines[0]||"")===normalize(msg.audio.performer)) lines.shift();
   const lyrics=lines.join("\n").trim();
   s.last=parsed.title.slice(0,180);s.writing=false;
   const card:Card={link:item.link,title:s.last,artist:msg.audio?.performer?.slice(0,100),part:parsed.part,meeting:s.meeting,category:s.category};
   if(lyrics.includes("\n")) card.lyrics=lyrics.slice(0,6000);
   return {card,text:s.last+" · "+(parsed.part?parts[parsed.part]:"Conferir versão"),keys:menu};
 }
 if(s.writing && s.last && text && !msg.forward_origin && !text.startsWith("/") && !text.includes("t.me/")){
   s.writing=false;
   return {lyrics:text.slice(0,6000),title:s.last,text:"Letra vinculada a "+s.last,keys:menu};
 }
 return {text:"No grupo ou canal, toque na mensagem, escolha Copiar link e envie aqui. Use o link da mensagem, não o convite do grupo.",keys:menu};
}
