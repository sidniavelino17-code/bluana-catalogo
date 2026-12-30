// Never log or echo the supplied secret, including on parse failure.
export function parseToken(raw=""){
 const clean=raw.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g,"").trim();
 const error=(reason:string)=>({token:"",error:"Catálogo v6 · "+reason+" Confira TELEGRAM_BOT_TOKEN em bluana-catalogo → Production."});
 if(!clean)return error("Segredo vazio ou ausente.");
 if(clean.length>4096)return error("Texto muito longo. Copie apenas o código do BotFather.");
 if((clean.match(/\d+\s*[:：]/g)||[]).length>1)return error("Há vários códigos ou horários. Cole somente um token.");
 const value=clean.replace(/^TELEGRAM_BOT_TOKEN\s*=\s*/i,"").replace(/^["'“‘\x60]|["'”’\x60]$/g,"").trim();
 const match=/^(?:https:\/\/api\.telegram\.org\/bot|bot)?([1-9]\d*)\s*[:：]\s*([A-Za-z0-9_-]+)(?:\/getMe)?$/i.exec(value);
 if(match)return {token:match[1]+":"+match[2],error:""};
 if(/^\d+$/.test(value))return error("Só há números. O ID sozinho não é o token.");
 if(/^@|t\.me\//i.test(value))return error("Foi encontrado um nome ou link do Telegram.");
 if(!/[:：]/.test(value))return error("Falta o separador entre o número e o código.");
 if(/\s/.test(value))return error("Há texto extra, espaços ou quebras de linha dentro do código.");
 return error("Código incompleto ou com caracteres inválidos.");
}
