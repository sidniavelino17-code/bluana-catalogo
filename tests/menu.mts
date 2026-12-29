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
