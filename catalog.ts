export function post(link:string) {
  const m=/^https:\/\/t\.me\/(c\/[1-9]\d{0,15}|[a-z][a-z0-9_]{0,31})\/(?:([1-9]\d{0,12})\/)?([1-9]\d{0,12})\/?(?:\?single)?$/i.exec(link.trim());
  if(!m)return "";
  const name=m[1]!.toLowerCase();
  if(["c","s","joinchat","addlist","proxy","share","login","contact","invoice","addstickers","boost","confirmphone","setlanguage","socks","giftcode","m","iv","bg","nft"].includes(name))return "";
  return "https://t.me/"+(name==="cancoesiurd"?"cancoesIURD":name)+"/"+(m[2]?m[2]+"/":"")+m[3];
}

type Message={
  from?:{id:number}; chat?:{id:number;type:string};
  forward_origin?:{type:string;chat?:{id?:number;username?:string};message_id?:number};
  audio?:{title?:string;file_name?:string}; caption?:string; text?:string;
};
export type Update={update_id:number;message?:Message};

export function catalogPage(updates:Update[],owner:string) {
  const items=new Map<string,string>();
  let offset=0;
  for(const update of updates){
    offset=Math.max(offset,update.update_id+1);
    const m=update.message;
    if(m?.chat?.type!=="private" || String(m.chat.id)!==owner || String(m.from?.id)!==owner) continue;
    const origin=m.forward_origin;
    const privateId=String(origin?.chat?.id??"").match(/^-100([1-9]\d*)$/)?.[1];
    const source=origin?.chat?.username || (privateId?"c/"+privateId:"");
    const link=origin?.type==="channel" && source && Number.isSafeInteger(origin.message_id)
      ? post("https://t.me/"+source+"/"+origin.message_id) : post(m.text??"");
    if(!link) continue;
    const title=m.audio?.title?.trim() || m.caption?.trim().split("\n")[0]?.trim()
      || m.audio?.file_name?.replace(/\.[^.]+$/,"").trim() || "Publicação "+link.slice("https://t.me/".length).replaceAll("/"," · ");
    if(!items.has(link)) items.set(link,title.slice(0,180));
  }
  return {offset,items:Array.from(items,([link,title])=>({link,title}))};
}
