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
type State={mode?:string;day?:number;meeting?:string;category?:string;last?:string;writing?:boolean;direct?:boolean};
export type Card={link:string;title:string;meeting?:string;category?:string;lyrics?:string;part?:string;artist?:string};
export function handle(u:Update,s:State,owner:string,now=Date.now()){
 const msg=u.message as (NonNullable<Update["message"]>&{audio?:{performer?:string;title?:string;file_name?:string}})|undefined;
 if(!msg || msg.chat?.type!=="private" || String(msg.chat.id)!==owner || String(msg.from?.id)!==owner) return;
 const raw=msg.text?.trim()||"";
 const text=msg.forward_origin?"":raw.replace(/^(?:📅|🎯|📂|🔄|➡️|🏠|📝|❔|✅|⬅️) /u,"");
 const current=meetings.indexOf(s.meeting||"");
 const stage=Object.keys(stages).find(k=>stages[k]===s.category||"fju-"+stages[k]===s.category);
 const destination=current<0?"Sem destino · arquivos em Especiais":days[current]+" · "+(stage||"Geral");
 const order=choices[current]?.split("|")||[];
 const at=order.indexOf(stage||"");
 const next=at>=0?order[at+1]:undefined;
 const tools=["Pesquisar","Favoritos","Desfazer envio","Preparar reunião de hoje","Meu painel","Montar roteiro","Conferir versões"];
 const home=[...tools,"📅 Hoje","🎯 Escolher dia","📂 Fila","❔ Ajuda"];
 function actions(follow=next){
   return [...(follow?["➡️ "+follow]:[]),"🔄 Trocar etapa","📅 Trocar dia","📂 Fila",...(s.last&&!s.direct?["📝 Enviar letra"]:[]),"Pesquisar","Favoritos","Desfazer envio","Montar roteiro","Meu painel","✅ Finalizar","🏠 Menu"];
 }
 const menu=current<0?[...home,...(s.last&&!s.direct?["📝 Enviar letra"]:[])]:actions();
 const mode=s.mode;delete s.mode;
 const commands=["Pesquisar","/buscar","Favoritos","/favoritos","Desfazer envio","/desfazer","Confirmar retirada","Favoritar","Remover favorito","Editar título","Editar reunião","Editar etapa","Salvar alteração","Mais resultados","Voltar à busca","Anterior"];
 if(text&&(commands.includes(text)||/^Abrir [1-6]$/.test(text)||text.startsWith("/buscar ")||((mode==="search"||mode==="title"||mode==="meeting"||mode==="category")&&!text.startsWith("/")&&!["Menu","Finalizar"].includes(text)&&!text.includes("t.me/")))){
   s.writing=false;delete s.day;
   return {manage:{text,mode,days,meetings,stages,choices},text:"Minha biblioteca",keys:menu};
 }
 const dayKeys=[...days,"🏠 Menu"];
 const stageKeys=(d:number)=>[...choices[d]!.split("|"),"Mais etapas","⬅️ Dias","🏠 Menu"];
 const today=(new Date(now-3*3600000).getUTCDay()+6)%7;
 if(["Meu painel","/painel","Conferir versões","/versoes","Montar roteiro","/roteiro","Preparar reunião de hoje","/preparar","Confirmar roteiro","Cancelar roteiro","Outra sugestão"].includes(text)){
   s.writing=false;delete s.day;
   const d=text==="Preparar reunião de hoje"||text==="/preparar"?today:current;
   if(["Meu painel","/painel"].includes(text))return {studio:"panel",text:"📊 Meu painel",keys:[...tools,"📂 Fila","🏠 Menu"]};
   if(["Conferir versões","/versoes"].includes(text))return {studio:"versions",text:"🎼 Versões",keys:["Meu painel","🏠 Menu"]};
   if(text==="Confirmar roteiro"||text==="Cancelar roteiro"||text==="Outra sugestão")return {studio:text==="Confirmar roteiro"?"confirm":text==="Outra sugestão"?"rotate":"cancel",text:"Roteiro",keys:menu};
   if(d<0)return {text:"Escolha um dia e uma etapa. Depois toque em Montar roteiro.",keys:dayKeys};
   return {studio:"plan",plan:{meeting:meetings[d],day:days[d],steps:choices[d]!.split("|").map(label=>({label,key:d===7&&label!=="Agitação"?"fju-"+stages[label]:stages[label]}))},text:"Roteiro",keys:menu};
 }
 const day=text==="Hoje"||text==="/hoje"?today:days.indexOf(text);
 if(day>=0||text==="Trocar etapa"&&current>=0){
   const d=day>=0?day:current;
   s.day=d;s.writing=false;
   return {text:"📅 "+days[d]+" · Escolha a etapa antes de enviar.",keys:stageKeys(d)};
 }
 if(["Escolher dia","Trocar dia","Dias","/dias"].includes(text)){
   delete s.day;s.writing=false;
   return {text:"Qual reunião?",keys:dayKeys};
 }
 if(text==="Mais etapas"&&s.day!==undefined){
   return {text:days[s.day]+" · Outras etapas",keys:["Fundo","Oração","Adoração","Louvor","Guerra","Ceia","Apelo","Encerramento",days[s.day]!,"🏠 Menu"]};
 }
 if(text==="Automático"||text==="Finalizar"){
   delete s.day;delete s.meeting;delete s.category;delete s.last;s.writing=false;
   return {text:"✅ Destino encerrado. A fila foi preservada.",keys:home};
 }
 if(["/start","/menu","Menu","Fila","/fila","Ajuda","/ajuda"].includes(text)){
   delete s.day;s.writing=false;
   if(text==="Fila"||text==="/fila")return {queue:true,text:"📂 "+destination,keys:menu};
   if(text==="Ajuda"||text==="/ajuda")return {text:"Escolha o dia e a etapa. Envie seus arquivos pelo clipe (até 20 MB cada). Links e encaminhamentos vão ao catálogo. Abra a Biblioteca para sincronizar. Finalizar limpa só o destino.",keys:menu};
   return {text:"🎵 BluAna\n"+destination+"\n"+(current<0?"Toque em Hoje ou escolha a reunião.":"Envie arquivos ou links. O destino continua ativo."),keys:menu};
 }
 if((s.day!==undefined||current>=0&&!s.writing)&&Object.hasOwn(stages,text)){
   const d=s.day??current;
   s.meeting=meetings[d];s.category=stages[text];
   if(d===7&&["inicio","busca"].includes(s.category!))s.category="fju-"+s.category;
   delete s.day;delete s.last;s.writing=false;
   const sequence=choices[d]!.split("|");
   const index=sequence.indexOf(text);
   const follow=index<0?"":sequence[index+1]||"";
   return {text:"🎯 "+days[d]+" · "+text+"\nEnvie os arquivos ou links dessa etapa.",keys:actions(follow)};
 }
 if(s.day!==undefined)return {text:"Escolha a etapa de "+days[s.day]+" e reenvie a mensagem. Nada foi salvo.",keys:stageKeys(s.day)};
 if(text==="Enviar letra"||text==="/letra"){
   s.writing=!!s.last&&!s.direct;
   return s.writing?{text:"Cole a letra de "+s.last+" em uma mensagem.",keys:["🏠 Menu"]}:{text:s.direct?"Para arquivos, inclua a letra na legenda ou edite a música no BluAna.":"Envie primeiro uma publicação ao catálogo.",keys:menu};
 }
 function hint(value:string){
   const words=normalize(value);
   return [["primicias|dizimo|oferta","Primícias"],["clamor|clamo","Clamor"],["milagre|cura","Milagre"],["entrega|me rendo","Entrega"],["espirito santo|busca|presenca","Busca"],["familia|casamento","Família"],["corinho","Corinhos"],["inicio|abertura","Início"]].find(([pattern])=>new RegExp(pattern!).test(words))?.[1];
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
   s.last=title;s.direct=true;s.writing=false;
   const upload={title,artist:file.performer?.slice(0,100)||"",lyrics:lines.length>1?lines.join("\n").slice(0,6000):"",part:parsed.part||"V",meeting:s.meeting||"especiais",category:s.category||"",ext,size:file.file_size,fileId:file.file_id,unique:file.file_unique_id};
   const suggestion=hint(title+" "+caption);
   const tip=suggestion&&suggestion!==stage?"\nSugestão para conferir · "+suggestion:"";
   if(suggestion&&!s.category)upload.category=stages[suggestion]!;
   return {upload,text:"🎧 "+title+" · "+(parsed.part?parts[parsed.part]:"Áudio")+"\nNa fila · "+destination+tip,keys:menu.filter(k=>!k.includes("Enviar letra"))};
 }
 const item=catalogPage([u],owner).items[0];
 if(item){
   const caption=msg.caption?.trim()||"";
   const parsed=identify(msg.audio?.title||msg.audio?.file_name||item.title,caption);
   const lines=caption.split("\n");
   if(normalize(identify(lines[0]||"").title)===parsed.id) lines.shift();
   if(msg.audio?.performer && normalize(lines[0]||"")===normalize(msg.audio.performer)) lines.shift();
   const lyrics=lines.join("\n").trim();
   s.direct=false;s.last=parsed.title.slice(0,180);s.writing=false;
   const card:Card={link:item.link,title:s.last,artist:msg.audio?.performer?.slice(0,100),part:parsed.part,meeting:s.meeting,category:s.category};
   if(lyrics.includes("\n")) card.lyrics=lyrics.slice(0,6000);
   const suggestion=hint(s.last+" "+lyrics);
   if(suggestion&&!card.category)card.category=stages[suggestion];
   return {card,text:"🔗 "+s.last+" · "+(parsed.part?parts[parsed.part]:"Publicação")+"\nCatálogo · "+(current<0?"Automático":destination)+(suggestion&&suggestion!==stage?"\nSugestão · "+suggestion:""),keys:[...new Set([...menu,"📝 Enviar letra"])]};
 }
 if(s.writing && s.last && text && !msg.forward_origin && !text.startsWith("/") && !text.includes("t.me/")){
   s.writing=false;
   return {lyrics:text.slice(0,6000),title:s.last,text:"Letra vinculada a "+s.last,keys:menu};
 }
 return {text:"No grupo ou canal, toque na mensagem, escolha Copiar link e envie aqui. Use o link da mensagem, não o convite do grupo.",keys:menu};
}
