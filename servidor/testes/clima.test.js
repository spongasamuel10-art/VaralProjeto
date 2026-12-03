import test from 'node:test';
import assert from 'node:assert/strict';
import {converterResposta,createClimaClient,descricaoCodigo} from '../clima.js';
const fake={current:{temperature_2m:22.2,weather_code:2,wind_speed_10m:7.1,time:'2026-11-27T15:00'},hourly:{time:['2026-11-27T14:00','2026-11-27T15:00'],precipitation_probability:[14,22]}};
test('previsao de referencia: temperatura, condicao, chuva e vento',()=>{
 const c=converterResposta(fake,1000);
 assert.equal(c.temperatura_c,22.2);assert.equal(c.descricao,'Parcialmente nublado');
 assert.equal(c.prob_chuva_pct,22);assert.equal(c.vento_kmh,7.1);
});
test('dados da fonte externa nao sao substituidos por tempo seco da ESP32',()=>{
 assert.equal(descricaoCodigo(2),'Parcialmente nublado');
 assert.equal(converterResposta(fake,1000).origem,'previsao_meteorologica');
});
test('previsao cacheada e declaradamente desatualizada quando internet cai',async()=>{
 let time=10000000,calls=0;
 const request=async()=>{calls++;if(calls>1)throw new Error('offline');return {ok:true,json:async()=>fake};};
 const get=createClimaClient({request,now:()=>time});
 const a=await get();time+=10*60*1000+1;
 const b=await get();assert.equal(a.desatualizado,false);assert.equal(b.desatualizado,true);
});
test('sem internet e sem cache, resposta nao inventa meteorologia',async()=>{
 const get=createClimaClient({request:async()=>{throw new Error('offline');}});
 await assert.rejects(get(),e=>e.code===503);
});
