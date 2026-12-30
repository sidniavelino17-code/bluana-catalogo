type Track={id:string;title:string;artist?:string;category:string;meetings:string[];parts:string[];version?:string;lyrics?:boolean};
type Edit={id:string;version:string;title?:string;category?:string;meetings?:string[]};
type Session={query?:string;favoritesOnly?:boolean;page?:number;ids?:string[];selected?:string;draft?:Edit;day?:number;undo?:string};
type Command={text:string;mode?:string;days:string[];meetings:string[];stages:Record<string,string>;choices:string[]};
export function manage(cmd:Command,ctx:{session:Session;favorites:string[];tracks:Track[];pending:boolean;receipt?:string;last?:{key:string;title:string}}){
 const {text,mode,days,meetings,stages,choices}=cmd;
 const {session:s,tracks,favorites:f}=ctx;
 const out=(text:string,keys:string[]=[],mode?:string,edit?:Edit,undo?:string)=>({text,keys:[...keys,"🏠 Menu"],mode,edit,undo});
 const clean=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const day=(id:string)=>days[meetings.indexOf(id)]||id;
 const label=(id:string)=>Object.keys(stages).find(k=>stages[k]===id||"fju-"+stages[k]===id)||id||"Sem etapa";
 if(text==="Desfazer envio"||text==="/desfazer"){
   s.undo=ctx.last?.key;
   return ctx.last?out("Retirar da fila? "+ctx.last.title,["Confirmar retirada"]):out("O último envio já foi sincronizado ou está em processamento.");
 }
 if(text==="Confirmar retirada"){
   const id=s.undo;delete s.undo;
   return id&&ctx.last?.key===id?out("Envio retirado da fila.",[],undefined,undefined,id):out("A fila mudou. Nenhum arquivo foi removido.");
 }
 if(!tracks.length)return out("Abra a Biblioteca do BluAna e sincronize para consultar as músicas.");
 if(text==="Pesquisar"||text==="/buscar")return out("Digite parte do título ou do nome do artista. Busca nos cadastros recentes."+(ctx.receipt?"\n"+ctx.receipt:""),["Favoritos"],"search");
 if(mode==="search"||["Favoritos","/favoritos","Voltar à busca","Mais resultados","Anterior"].includes(text)||text.startsWith("/buscar ")){
   if(!["Voltar à busca","Mais resultados","Anterior"].includes(text)){
     s.favoritesOnly=["Favoritos","/favoritos"].includes(text);
     s.query=s.favoritesOnly?"":clean(text.replace(/^\/buscar +/,"")).slice(0,100);s.page=0;
   }
   const matches=tracks.filter(t=>s.favoritesOnly?f.includes(t.id):clean(t.title+" "+(t.artist||"")).includes(s.query||""));
   const offset=Math.max(0,Math.min(Math.max(0,Math.ceil(matches.length/6)-1),(s.page||0)+(text==="Mais resultados"?1:text==="Anterior"?-1:0)));
   s.page=offset;
   const list=matches.slice(offset*6,offset*6+6);s.ids=list.map(t=>t.id);
   const lines=list.map((t,i)=>(i+1)+". "+(f.includes(t.id)?"⭐ ":"")+t.title+" · "+(t.artist||label(t.category)));
   const keys=list.map((_,i)=>"Abrir "+(i+1));
   if(offset)keys.push("Anterior");
   if(matches.length>(offset+1)*6)keys.push("Mais resultados");
   return out((s.favoritesOnly?"⭐ Favoritos":"🔎 Resultados")+" · "+matches.length+"\n"+(lines.join("\n")||"Nenhuma música encontrada nos cadastros recentes."),[...keys,"Pesquisar"]);
 }
 if(/^Abrir [1-6]$/.test(text)){s.selected=s.ids?.[Number(text.slice(-1))-1];delete s.draft;}
 const t=tracks.find(x=>x.id===s.selected);
 if(!t)return out("Pesquise e escolha uma música.",["Pesquisar"]);
 const back=["Voltar à busca"];
 if(text==="Favoritar"&&!f.includes(t.id))f.push(t.id);
 if(text==="Remover favorito"&&f.includes(t.id))f.splice(f.indexOf(t.id),1);
 if(text==="Salvar alteração"){
   const edit=s.draft;delete s.draft;
   if(!edit||edit.id!==t.id||ctx.pending||t.version!==edit.version)return out("Ficha desatualizada ou edição pendente. Sincronize e tente novamente.",back);
   return out("Alteração na fila. Abra a Biblioteca para aplicar.",back,undefined,edit);
 }
 if(text.startsWith("Editar ")||["title","meeting","category"].includes(mode||"")){
   if(ctx.pending||!t.version)return out("Abra a Biblioteca atualizada e sincronize antes de editar.",back);
   if(text.startsWith("Editar "))delete s.draft;
   if(text==="Editar título")return out("Digite o novo título de "+t.title,[],"title");
   if(text==="Editar reunião")return out("Escolha a reunião. Só a primeira será substituída. As demais serão mantidas.",days,"meeting");
   const edit:Edit={id:t.id,version:t.version};
   if(mode==="title"){
     if(text.length>180||/[\r\n]/.test(text))return out("Use uma linha com até 180 caracteres.",[],"title");
     edit.title=text;
   }else{
     if(mode==="meeting"||text==="Editar etapa"){
       s.day=mode==="meeting"?days.indexOf(text):meetings.indexOf(t.meetings[0]||"");
       if(s.day<0)return out("Escolha uma reunião válida.",["Editar reunião"]);
       return out("Etapa de "+days[s.day],Array.from(new Set([...choices[s.day]!.split("|"),"Fundo","Oração","Adoração","Louvor","Guerra","Ceia","Apelo","Encerramento"])),"category");
     }
     const d=s.day;
     if(d===undefined||!Object.hasOwn(stages,text))return out("Escolha uma etapa válida.",["Editar reunião"]);
     edit.category=d===7&&["Início","Busca"].includes(text)?"fju-"+stages[text]:stages[text];
     edit.meetings=[...new Set([meetings[d]!,...t.meetings.slice(1)])];
   }
   s.draft=edit;
   return out(t.title+" → "+(edit.title||edit.meetings!.map(day).join(", ")+" · "+label(edit.category!)),["Salvar alteração",...back]);
 }
 const related=tracks.filter(x=>clean(x.title)===clean(t.title));
 const versions=[...new Set(related.flatMap(x=>x.parts))];
 const summary=related.length>1?"\nMesmo título · "+related.length+" fichas · "+versions.join(" / "):"";
 return out(t.title+"\n"+(t.artist||"")+"\n"+t.meetings.map(day).join(", ")+" · "+label(t.category)+"\n"+(t.parts.join(" · ")||"Sem áudio")+(t.lyrics?" · Letra ✓":"")+summary,[f.includes(t.id)?"Remover favorito":"Favoritar","Editar título","Editar reunião","Editar etapa",...back]);
}
