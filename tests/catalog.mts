import assert from "node:assert/strict";
import worker from "../index.ts";
const env={BLUANA_OWNER_ID:"me",TELEGRAM_OWNER_ID:"22",TELEGRAM_BOT_TOKEN:"bot123:test_value"};
let count=0;
let status=200;
const original=globalThis.fetch;
globalThis.fetch=async (url,init)=>{
 if(String(url).endsWith("/api/catalog-session"))return Response.json({id:"me"});
 count++;
 assert.equal(url,"https://api.telegram.org/bot123:test_value/getUpdates");
 assert.equal(new URLSearchParams(String(init?.body)).get("offset"),"6");
 if(status===0) throw Error("private");
 if(status===502 && count===1)return new Response(null,{status});
 if(status===502 || status===200)return Response.json({ok:true,result:[{update_id:7,message:{from:{id:22},chat:{id:22,type:"private"},text:"https://t.me/cancoesIURD/26"}}]});
 return Response.json({ok:false,parameters:{retry_after:42}},{status});
};
async function run(code:number){
 status=code;count=0;
 const response=await worker.fetch(new Request("https://example.invalid/catalog",{method:"POST",headers:{authorization:"Bearer dummy"},body:'{"offset":6}'}),env);
 return await response.json();
}
try {
 assert.equal((await run(200)).page.items.length,1);
 assert.equal((await run(502)).page.offset,8);
 assert.equal(count,2);
 assert.match((await run(429)).error,/42 segundos/);
 assert.equal(count,1);
 assert.match((await run(409)).error,/webhook/);
 assert.match((await run(401)).error,/token/);
 assert.match((await run(0)).error,/rede/);
 assert.equal(count,2);
 env.TELEGRAM_BOT_TOKEN="link inválido";
 assert.match((await run(200)).error,/formato/);
 assert.equal(count,0);
 console.log("OK");
} finally {globalThis.fetch=original;}
