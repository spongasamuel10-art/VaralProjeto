// Fonte meteorologica externa. Separada dos sensores da ESP32.
// A API Open-Meteo exige internet no computador que executa o servidor.
// O motor e o controle de chuva continuam dependendo apenas do sensor fisico.
const LAT=-29.1681;
const LON=-51.1794;
const URL='https://api.open-meteo.com/v1/forecast?latitude='+LAT+'&longitude='+LON+
  '&current=temperature_2m,weather_code,wind_speed_10m'+
  '&hourly=precipitation_probability&forecast_days=2&timezone=America%2FSao_Paulo';
const VALID_MS=10*60*1000;
const HOLD_MS=3*60*60*1000;

export function descricaoCodigo(codigo){
  const c=Number(codigo);
  if(c===0)return 'Céu limpo';
  if(c===1)return 'Predomínio de sol';
  if(c===2)return 'Parcialmente nublado';
  if(c===3)return 'Nublado';
  if(c===45||c===48)return 'Neblina';
  if([51,53,55,56,57].includes(c))return 'Garoa';
  if([61,63,65,66,67].includes(c))return 'Chuva';
  if([71,73,75,77,85,86].includes(c))return 'Neve';
  if([80,81,82].includes(c))return 'Pancadas de chuva';
  if([95,96,99].includes(c))return 'Trovoadas';
  return 'Condição não informada';
}
function valNumero(n){return typeof n==='number'&&Number.isFinite(n)?n:null;}
export function converterResposta(api,agora=Date.now()){
  const atual=api?.current, horas=api?.hourly;
  if(!atual || valNumero(atual.temperature_2m)===null)throw new Error('Resposta meteorológica inválida.');
  const tempo=String(atual.time||'');
  const chaveHora=tempo.slice(0,13);
  const indice=Array.isArray(horas?.time)?horas.time.findIndex(h=>String(h).slice(0,13)===chaveHora):-1;
  const prob=indice>=0 ? valNumero(horas.precipitation_probability?.[indice]):null;
  return {
    ok:true, origem:'previsao_meteorologica', cidade:'Caxias do Sul', fonte:'Open-Meteo',
    temperatura_c:valNumero(atual.temperature_2m),
    descricao:descricaoCodigo(atual.weather_code),
    vento_kmh:valNumero(atual.wind_speed_10m),
    prob_chuva_pct:prob, atualizado_em:agora, desatualizado:false
  };
}
export function createClimaClient({request=fetch,now=()=>Date.now(),timeoutMs=5000}={}){
  let ultimo=null,obtendo=null;
  return async function obterClima(){
    const hoje=now();
    if(ultimo && hoje-ultimo.atualizado_em<VALID_MS)return ultimo;
    if(obtendo)return obtendo;
    obtendo=(async()=>{
      try{
        const resp=await request(URL,{headers:{'Accept':'application/json'},signal:AbortSignal.timeout(timeoutMs)});
        if(!resp.ok)throw new Error('Serviço meteorológico indisponível.');
        const resultado=converterResposta(await resp.json(),now());
        ultimo=resultado;
        return resultado;
      }catch{
        if(ultimo&&now()-ultimo.atualizado_em<HOLD_MS)return {...ultimo,desatualizado:true};
        const erro=new Error('Previsão indisponível: o computador precisa de internet para consultar o clima de Caxias do Sul.');
        erro.code=503;
        throw erro;
      }finally{obtendo=null;}
    })();
    return obtendo;
  };
}
