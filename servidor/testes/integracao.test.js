import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {AuthStore} from '../auth-store.js';
import {createServer} from '../server.js';
import {createEsp32Client} from '../esp32-local.js';

async function listen(server){await new Promise(r=>server.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+server.address().port;}
async function end(server){await new Promise(r=>server.close(r));}
const events=[{id:1,segundos:2,texto:'Servidor HTTP iniciado'}];
const status={revisao:'R5E',chuva:false,limite_recolhido:false,limite_estendido:false,posicao:'intermediaria',motor:'parado',modo:'pausado',falha:false,erro:'',seco_ms:14000,tempo_estendido_ms:0,tempo_recolhido_ms:0,tempo_motor_ms:0,acionamentos:0,event_seq:1};
function fakeEsp(){return http.createServer((req,res)=>{
  res.setHeader('Content-Type','application/json');
  if(req.url==='/api/status')res.end(JSON.stringify(status));
  else if(req.url==='/api/eventos')res.end(JSON.stringify({eventos:events}));
  else if(req.url.startsWith('/api/cmd?')&&req.method==='POST')res.end(JSON.stringify({ok:true,msg:'Comando aceito'}));
  else {res.writeHead(404);res.end('{}');}
});}
function j(r){return r.json();}
async function session(allow=false){
 const esp=fakeEsp(),espURL=await listen(esp);
 const temp=mkdtempSync(join(tmpdir(),'varal-senai-'));
 const store=new AuthStore(join(temp,'contas.sqlite'));
 const server=createServer({store,esp32:createEsp32Client({baseURL:espURL}),clima:async()=>({ok:true,temperatura_c:22,descricao:'Parcialmente nublado',prob_chuva_pct:22,vento_kmh:7,atualizado_em:Date.now()}),permitirMovimento:allow});
 const url=await listen(server);
 const finish=async()=>{await end(server);await end(esp);store.fechar();rmSync(temp,{recursive:true,force:true});};
 const cadastro=await fetch(url+'/api/auth/cadastro',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'ensaio@example.org',senha:'senha-teste-segura-123'})});
 assert.equal(cadastro.status,201);
 const d=await j(cadastro),token=d.token;
 return {url,store,finish,token,esp};
}
test('login, status e eventos pela ESP32 sem Firebase',async()=>{
 const s=await session(false);
 try{
  const without=await fetch(s.url+'/api/status');assert.equal(without.status,401);
  const headers={Authorization:'Bearer '+s.token};
  const r=await fetch(s.url+'/api/status',{headers});assert.equal(r.status,200);
  const st=await j(r);assert.equal(st.revisao,'R5E');assert.equal(st.controle_liberado,false);
  assert.ok(Date.now()-st.atualizado_em<3000);
  const ev=await j(await fetch(s.url+'/api/eventos',{headers}));assert.equal(ev.eventos.length,1);
  const weather=await j(await fetch(s.url+'/api/clima',{headers}));assert.equal(weather.temperatura_c,22);
  const cmd=await fetch(s.url+'/api/cmd',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({acao:'recolher'})});
  assert.equal(cmd.status,423);assert.match((await j(cmd)).erro,/bloqueados/);
  const stop=await fetch(s.url+'/api/cmd',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({acao:'parar'})});assert.equal(stop.status,200);
  const unknown=await fetch(s.url+'/api/cmd',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({acao:'desligar_tudo'})});assert.equal(unknown.status,400);
  const html=await fetch(s.url+'/');assert.equal(html.status,200);assert.match(await html.text(),/Bem-vindo ao Varal Inteligente/);
  const sw=await fetch(s.url+'/sw.js');assert.equal(sw.status,200);assert.match(await sw.text(),/allowed\.has/);
 }finally{await s.finish();}
});
test('comandos autenticados liberados somente em modo autorizado',async()=>{
 const s=await session(true);
 try{
  const h={Authorization:'Bearer '+s.token,'Content-Type':'application/json'};
  let v=await j(await fetch(s.url+'/api/status',{headers:h}));assert.equal(v.controle_liberado,true);
  const r=await fetch(s.url+'/api/cmd',{method:'POST',headers:h,body:JSON.stringify({acao:'recolher'})});assert.equal(r.status,200);assert.equal((await j(r)).ok,true);
  const noToken=await fetch(s.url+'/api/cmd',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acao:'recolher'})});assert.equal(noToken.status,401);
 }finally{await s.finish();}
});
test('ESP32 indisponivel produz erro 503',async()=>{
  const broken=createEsp32Client({baseURL:'http://127.0.0.1:1',timeoutMs:300});
  await assert.rejects(()=>broken.status(),e=>e.code===503&&/ESP32 indisponível/.test(e.message));
});
