// Conexão HTTP local com a ESP32. Nunca expõe Firebase nem redireciona URLs do navegador.
const MSG_OFFLINE = 'ESP32 indisponível na rede Varal-SENAI. Confira a rede Wi-Fi e http://192.168.4.1/api/status.';
function erro(mensagem,codigo=503){return Object.assign(new Error(mensagem),{code:codigo});}
export function createEsp32Client({baseURL='http://192.168.4.1',timeoutMs=3000,fetchImpl=fetch}={}){
  const url=new URL(baseURL);
  if(url.protocol!=='http:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)
    throw Error('VARAL_ESP32_URL deve ser a origem HTTP da ESP32, por exemplo http://192.168.4.1');
  const origem=url.origin;
  async function request(endpoint,method='GET'){
    let res;
    try {
      res=await fetchImpl(origem+endpoint,{method,headers:{'Accept':'application/json'},signal:AbortSignal.timeout(timeoutMs),cache:'no-store'});
    } catch {throw erro(MSG_OFFLINE,503);}
    let data;
    try {data=await res.json();}catch{throw erro('A ESP32 devolveu dados inválidos.',502);}
    if(!res.ok||data?.ok===false){
      const status=[400,409,423,429,503].includes(res.status)?res.status:502;
      throw erro(String(data?.msg||data?.erro||`Comando recusado pela ESP32 (HTTP ${res.status})`).slice(0,240),status);
    }
    return data;
  }
  return {
    async status(){const s=await request('/api/status');if(!s||typeof s!=='object'||typeof s.motor!=='string'||typeof s.posicao!=='string')throw erro('Status recebido da ESP32 incompleto.',502);return s;},
    async eventos(){return request('/api/eventos');},
    async comando(acao){return request('/api/cmd?acao='+encodeURIComponent(acao),'POST');}
  };
}
