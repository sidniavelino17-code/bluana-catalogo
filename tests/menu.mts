import {handle} from "../menu.ts";
import assert from "node:assert/strict";
const state={};
const send=(m,from=22)=>handle({update_id:1,message:{from:{id:from},chat:{type:"private",id:from},...m}},state,"22");
assert.equal(send({text:"Segunda"},25),undefined);
send({text:"Segunda"});send({text:"Primícias"});
for(const part of ["PR","P","BR","RB","F","B","R"]){
 const result=send({forward_origin:{type:"channel",chat:{username:"cancoesIURD"},message_id:3},audio:{title:"Exemplo ("+part+")"}});
 assert.equal(result.card.part,part==="RB"?"BR":part);
 assert.equal(result.card.category,"primicias");
 assert.equal(result.card.title,"Exemplo");
}
send({text:"Enviar letra"});assert.equal(send({text:"Texto de teste"}).title,"Exemplo");
send({text:"Finalizar"});assert.equal(state.meeting,undefined);
console.log("OK");

const other={forward_origin:{type:"channel",chat:{username:"OutroGrupo"},message_id:77},audio:{title:"Teste (P)"}};
assert.equal(send(other).card.link,"https://t.me/outrogrupo/77");
assert.equal(send(other,45),undefined);
assert.equal(send({...other,chat:{id:22,type:"group"}}),undefined);
assert.equal(send({forward_origin:{type:"channel",chat:{id:-100123456},message_id:78}}).card.link,"https://t.me/c/123456/78");
assert.equal(send({text:"https://t.me/c/123456/4/78"}).card.link,"https://t.me/c/123456/4/78");
assert.match(send({forward_origin:{type:"user"}}).text,/Copiar link/);
for(const text of ["https://t.me/+invite","https://t.me/joinchat/123","https://t.me.evil.test/outro/1","https://t.me/c/123"])assert.equal(send({text}).card,undefined);

send({text:"Finalizar"});
const today=handle({update_id:3,message:{from:{id:22},chat:{type:"private",id:22},text:"📅 Hoje"}},state,"22",Date.parse("2026-12-30T01:00:00Z"));
assert.match(today.text,/Terça/);
assert.equal(send(other).card,undefined);
assert.ok(send({text:"Início"}).keys.includes("➡️ Corinhos"));
send({text:"➡️ Corinhos"});
assert.equal(send(other).card.category,"corinhos");
send({text:"🔄 Trocar etapa"});
send({text:"🏠 Menu"});
assert.equal(send(other).card.category,"corinhos");
send({text:"📅 Trocar dia"});send({text:"FJU"});send({text:"Início"});
assert.equal(send(other).card.category,"fju-inicio");
assert.equal(send({text:"📂 Fila"}).queue,true);
send({text:"✅ Finalizar"});
assert.equal(state.meeting,undefined);
