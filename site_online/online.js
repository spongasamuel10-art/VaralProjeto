// R6 - Controle remoto via Firebase Auth + Realtime Database.
// Nenhuma dependencia de localhost, IP privado, Node.js ou rede da ESP32.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import {getDatabase,ref,onValue,set,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-database.js';

const $=id=>document.getElementById(id);
const cfg=window.VARAL_FIREBASE;
const app=initializeApp(cfg);
const auth=getAuth(app);
const db=getDatabase(app);
const caminho=`dispositivos/${cfg.deviceId}`;
const texto=(s,n=160)=>String(s??'').slice(0,n);
const fmt=ms=>{
  const t=Math.max(0,Math.floor((Number(ms)||0)/1000)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;
  return h?`${h}h ${String(m).padStart(2,'0')}m`:`${m}m ${String(s).padStart(2,'0')}s`;
};
const refreshIcons=()=>{if(window.lucide)window.lucide.createIcons();};
let usuario=null,statusAtual=null,modoCadastro=false,enviando=false,controleLiberado=false;
let removaListeners=[],relogio=null,timerClima=null,erroPermissao='';
function aviso(msg,classe='error'){
  const el=$('account-error');el.className='auth-message '+classe;el.textContent=msg;
}
function conexao(ok,msg){
  $('connection-badge').classList.toggle('online',ok);
  $('connection-badge').classList.toggle('offline',!ok);
  $('connection-text').textContent=msg;
}
function mudarModo(registrar){
  modoCadastro=registrar;
  $('tab-entrar').classList.toggle('active',!registrar);
  $('tab-cadastrar').classList.toggle('active',registrar);
  $('tab-entrar').setAttribute('aria-selected',String(!registrar));
  $('tab-cadastrar').setAttribute('aria-selected',String(registrar));
  $('confirm-label').classList.toggle('hidden',!registrar);
  $('account-confirm').required=registrar;
  $('account-password').setAttribute('autocomplete',registrar?'new-password':'current-password');
  $('account-submit').textContent=registrar?'Criar minha conta':'Entrar';
  $('auth-hint').textContent=registrar?
    'Conta Firebase. O proprietário deve autorizar seu UID nas regras do banco para controlar o varal.':
    'Entre com sua conta do Firebase Authentication (diferente do cadastro antigo do PC).';
  aviso('','ok');
}
function limparListeners(){
  removaListeners.forEach(fn=>{try{fn();}catch{}});removaListeners=[];
  clearInterval(relogio);clearInterval(timerClima);relogio=timerClima=null;
  statusAtual=null;enviando=false;controleLiberado=false;erroPermissao='';
}
function mostrarLogin(){
  limparListeners();usuario=null;
  $('account-dashboard').classList.add('hidden');
  $('account-authbar').classList.add('hidden');
  $('account-popover').classList.add('hidden');
  $('account-menu-toggle').setAttribute('aria-expanded','false');
  $('account-login').classList.remove('hidden');
  conexao(false,'Sem login');
}
function erroAutenticacao(e){
  switch(e?.code){
    case 'auth/email-already-in-use':return 'Este e-mail já está cadastrado. Use Entrar.';
    case 'auth/invalid-email':return 'O e-mail informado é inválido.';
    case 'auth/weak-password':return 'Senha muito fraca. Use pelo menos 10 caracteres.';
    case 'auth/invalid-credential':return 'E-mail ou senha incorretos.';
    case 'auth/operation-not-allowed':return 'Ative E-mail/senha em Firebase Authentication → Método de login.';
    case 'auth/too-many-requests':return 'Muitas tentativas. Tente mais tarde.';
    case 'auth/network-request-failed':return 'Sem conexão com a internet.';
    default:return texto(e?.message||'Não foi possível acessar a conta.',180);
  }
}
$('tab-entrar').addEventListener('click',()=>mudarModo(false));
$('tab-cadastrar').addEventListener('click',()=>mudarModo(true));
$('account-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const bot=$('account-submit'),email=$('account-email').value.trim(),senha=$('account-password').value;
  if(modoCadastro && senha!==$('account-confirm').value){aviso('As senhas não coincidem.');return;}
  bot.disabled=true;bot.textContent=modoCadastro?'Criando conta...':'Entrando...';aviso('','ok');
  try{
    if(modoCadastro)await createUserWithEmailAndPassword(auth,email,senha);
    else await signInWithEmailAndPassword(auth,email,senha);
  }catch(err){aviso(erroAutenticacao(err));}
  finally{bot.disabled=false;bot.textContent=modoCadastro?'Criar minha conta':'Entrar';}
});
$('account-menu-toggle').addEventListener('click',()=>{
  const panel=$('account-popover'),abrir=panel.classList.contains('hidden');
  panel.classList.toggle('hidden',!abrir);
  $('account-menu-toggle').setAttribute('aria-expanded',String(abrir));
});
document.addEventListener('click',e=>{
  if(!$('account-authbar').contains(e.target)){
    $('account-popover').classList.add('hidden');
    $('account-menu-toggle').setAttribute('aria-expanded','false');
  }
});
$('account-logout').addEventListener('click',()=>signOut(auth).catch(e=>alert(erroAutenticacao(e))));

function eventosTela(val){
  const ui=$('event-logs');ui.replaceChildren();
  const linhas=Array.isArray(val?.eventos)?val.eventos:[];
  if(!linhas.length){const li=document.createElement('li');li.className='log-empty';li.textContent='Nenhum evento recente enviado pela ESP32.';ui.append(li);return;}
  linhas.slice(-18).reverse().forEach(e=>{
    const li=document.createElement('li'),a=document.createElement('span'),b=document.createElement('span');
    a.textContent=texto(e.texto);b.className='log-time';b.textContent='+'+fmt((Number(e.segundos)||0)*1000);
    li.append(a,b);ui.append(li);
  });
}
function desativarComandos(motivo){
  controleLiberado=false;
  ['btn-toggle-varal','btn-stop','btn-clear-fault','btn-clear-logs','check-auto'].forEach(id=>$(id).disabled=true);
  if(motivo)$('command-feedback').textContent=motivo;
}
function renderizar(s){
  statusAtual=s;
  const idade=Date.now()-Number(s.atualizado_em||0),recente=idade>-10000&&idade<30000;
  controleLiberado=Boolean(s.hardware_validado);
  const chuva=Boolean(s.chuva),pos=s.posicao||'intermediaria',mov=s.motor!=='parado',falha=Boolean(s.falha);
  conexao(recente,recente?'ESP32 online via Firebase':'ESP32 sem atualização recente');
  $('varal-status').textContent=falha?'FALHA':mov?(s.motor==='recolhendo'?'RECOLHENDO':'ESTENDENDO'):
    pos==='recolhidas'?'RECOLHIDO':pos==='estendidas'?'ESTENDIDO':pos==='conflito'?'CONFLITO':'POSIÇÃO DESCONHECIDA';
  $('box-varal').className='status-box'+(falha?' is-fault':mov?' is-moving':pos==='recolhidas'?' is-closed':pos==='estendidas'?' is-open':'');
  $('sensor-status').textContent=chuva?'CHUVA DETECTADA':'SECO';
  $('box-sensor').className='status-box'+(chuva?' is-wet':'');
  $('visualizer-percent').textContent=pos==='recolhidas'?'0%':pos==='estendidas'?'100%':'--';
  $('varal-progress').style.width=pos==='estendidas'?'100%':'0%';
  $('mode-badge').textContent=s.modo==='automatico'?'MODO AUTOMÁTICO':s.modo==='manual'?'MODO MANUAL':'PAUSADO';
  $('mode-badge').className='mode-tag'+(s.modo==='automatico'?'':' manual')+(s.modo==='pausado'?' paused':'');
  $('check-auto').checked=s.modo==='automatico';
  $('tempo-aberto-24h').textContent=fmt(s.tempo_estendido_ms);
  $('tempo-fechado-24h').textContent=fmt(s.tempo_recolhido_ms);
  $('sem-atual-aberto').textContent=`${Number(s.acionamentos||0)} acionamentos`;
  $('sem-atual-fechado').textContent=fmt(s.tempo_motor_ms);
  $('sem-ant-aberto').textContent=`FC1: ${s.limite_recolhido?'ATIVO':'LIVRE'}`;
  $('sem-ant-fechado').textContent=`FC2: ${s.limite_estendido?'ATIVO':'LIVRE'}`;
  const comando=$('btn-toggle-varal'),aposicao=pos==='recolhidas'?'estender':'recolher';
  let textoAcao=pos==='recolhidas'?'ESTENDER VARAL':'RECOLHER VARAL';
  if(mov)textoAcao='PARAR MOVIMENTO';
  if(chuva&&aposicao==='estender'&&!mov)textoAcao='NÃO ESTENDER: CHUVA';
  if(falha)textoAcao='FALHA — VERIFICAR';
  if(!controleLiberado)textoAcao='CONTROLE BLOQUEADO PARA TESTES';
  comando.textContent=textoAcao;
  comando.className='btn-primary-action '+(!controleLiberado||falha?'btn-blocked':mov||aposicao==='recolher'?'btn-recolher':'btn-estender');
  comando.disabled=!recente||enviando||falha||(!mov&&!controleLiberado)||(chuva&&aposicao==='estender'&&!mov);
  $('btn-stop').disabled=!recente||enviando;
  $('btn-clear-fault').disabled=!recente||enviando||!falha||!controleLiberado;
  $('btn-clear-logs').disabled=!recente||enviando;
  $('check-auto').disabled=!recente||enviando||falha||!controleLiberado;
  if(falha && $('control-diagnostics') && !$('control-diagnostics').open)$('control-diagnostics').open=true;
  if(!enviando)$('command-feedback').textContent=!controleLiberado?
    'Somente leitura e PARAR disponíveis até o hardware ser validado e HARDWARE_VALIDADO=true.':
    !recente?'ESP32 desconectada ou sem internet. O controle remoto está indisponível.':
    'Controle remoto ativo pelo Firebase. PARAR remoto depende da internet; mantenha um corte físico do motor.';
  refreshIcons();
}
function descricaoCodigo(c){
  const cod=Number(c);
  if(cod===0)return 'Céu limpo';if(cod===1)return 'Predomínio de sol';if(cod===2)return 'Parcialmente nublado';
  if(cod===3)return 'Nublado';if([45,48].includes(cod))return 'Neblina';
  if([51,53,55,56,57].includes(cod))return 'Garoa';
  if([61,63,65,66,67].includes(cod))return 'Chuva';
  if([80,81,82].includes(cod))return 'Pancadas de chuva';
  if([95,96,99].includes(cod))return 'Trovoadas';return 'Condição não informada';
}
async function atualizarClima(){
  if(!usuario)return;
  try{
    const url='https://api.open-meteo.com/v1/forecast?latitude=-29.1681&longitude=-51.1794&current=temperature_2m,weather_code,wind_speed_10m&hourly=precipitation_probability&forecast_days=2&timezone=America%2FSao_Paulo';
    const res=await fetch(url,{signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw new Error('Sem previsão');
    const d=await res.json(),current=d.current||{},horas=d.hourly||{};
    if(typeof current.temperature_2m!=='number')throw new Error('Previsão inválida');
    const chave=String(current.time||'').slice(0,13),index=Array.isArray(horas.time)?horas.time.findIndex(h=>String(h).slice(0,13)===chave):-1;
    const prob=index>=0?horas.precipitation_probability?.[index]:null;
    $('temp').textContent=String(Math.round(current.temperature_2m));
    $('weather-desc').textContent=descricaoCodigo(current.weather_code);
    $('rain-prob').textContent=typeof prob==='number'?Math.round(prob)+'%':'--%';
    $('wind-speed').textContent=typeof current.wind_speed_10m==='number'?Math.round(current.wind_speed_10m)+' km/h':'-- km/h';
    $('weather-updated').textContent='Previsão às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    $('weather-source').textContent='Previsão externa; chuva física medida pela ESP32.';
  }catch{
    $('temp').textContent='--';$('weather-desc').textContent='Previsão indisponível';
    $('rain-prob').textContent='--%';$('wind-speed').textContent='-- km/h';
    $('weather-updated').textContent='Sem previsão online';
    $('weather-source').textContent='A ESP32 não mede temperatura nem vento.';
  }
}
function erroBanco(e){
  erroPermissao=String(e?.code||'').toLowerCase().includes('permission')?
    `Acesso negado pelas regras Firebase. Autorize o UID ${usuario?.uid||'da sua conta'} em database.rules.json.`:
    'Erro ao receber dados do Firebase: '+texto(e?.message,130);
  conexao(false,'Sem acesso ao Firebase');
  desativarComandos(erroPermissao);
}
function conectarBanco(){
  removaListeners.push(onValue(ref(db,`${caminho}/status`),snap=>{
    const status=snap.val();
    if(status&&typeof status==='object')renderizar(status);
    else{conexao(false,'ESP32 ainda não enviou status');desativarComandos('Aguardando primeira sincronização da ESP32. Verifique Wi-Fi e credenciais do dispositivo.');}
  },erroBanco));
  removaListeners.push(onValue(ref(db,`${caminho}/eventos`),snap=>eventosTela(snap.val()),erroBanco));
  relogio=setInterval(()=>{
    if(statusAtual)renderizar(statusAtual);else if(!erroPermissao)conexao(false,'Aguardando ESP32...');
  },4000);
  atualizarClima();timerClima=setInterval(atualizarClima,10*60*1000);
}
onAuthStateChanged(auth,conta=>{
  limparListeners();
  if(!conta){mostrarLogin();return;}
  usuario=conta;
  $('account-password').value='';$('account-confirm').value='';
  $('account-login').classList.add('hidden');
  $('account-authbar').classList.remove('hidden');
  $('account-dashboard').classList.remove('hidden');
  $('account-user').textContent=`${conta.email} · UID: ${conta.uid}`;
  conexao(false,'Consultando Firebase...');
  conectarBanco();
},e=>aviso(erroAutenticacao(e)));

function gerarId(){
  if(crypto.randomUUID)return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
}
function aguardarResposta(id,timeout=12000){
  return new Promise((resolve,reject)=>{
    let unsubscribe=()=>{};
    const timer=setTimeout(()=>{unsubscribe();reject(new Error('Sem confirmação da ESP32. Verifique a conexão e o histórico antes de tentar novamente.'));},timeout);
    unsubscribe=onValue(ref(db,`${caminho}/resposta`),snap=>{
      const d=snap.val();
      if(d?.id!==id)return;
      clearTimeout(timer);unsubscribe();
      if(d.ok)resolve(texto(d.msg||'Comando executado',230));
      else reject(new Error(texto(d.msg||'Comando rejeitado',230)));
    },err=>{clearTimeout(timer);unsubscribe();reject(err);});
  });
}
async function enviarComando(acao){
  if(!usuario||enviando||!statusAtual)return;
  const online=Date.now()-Number(statusAtual.atualizado_em||0)<30000;
  if(!online){$('command-feedback').textContent='A ESP32 está offline. Não é possível comandar.';return;}
  if(!statusAtual.boot_id){$('command-feedback').textContent='Firmware antigo: grave a revisão R6 na ESP32.';return;}
  if(acao!=='parar'&&acao!=='limpar_historico'&&!controleLiberado)return;
  const id=gerarId();
  enviando=true;
  $('command-feedback').textContent='Enviando '+acao+' pela internet...';
  renderizar(statusAtual);
  try{
    // O servidor Firebase fornece o horario, evitando replay de comando antigo.
    await set(ref(db,`${caminho}/comando`),{
      id,acao,boot_id:statusAtual.boot_id,criado_em:serverTimestamp(),criado_em_cliente:Date.now()
    });
    $('command-feedback').textContent='Firebase recebeu o pedido. Aguardando confirmação da ESP32...';
    const msg=await aguardarResposta(id);
    $('command-feedback').textContent=msg;
  }catch(e){
    $('command-feedback').textContent=String(e?.code||'').includes('permission')?
      `Sem permissão de controle para o UID ${usuario.uid}. Configure as regras Firebase.`:
      (e?.message||'Falha ao enviar comando remoto.');
  }finally{
    enviando=false;
    // Manter mensagem de confirmacao visivel por alguns segundos.
    if(statusAtual){
      const msg=$('command-feedback').textContent;
      renderizar(statusAtual);
      $('command-feedback').textContent=msg;
    }
  }
}
$('btn-toggle-varal').addEventListener('click',()=>{
  if(!statusAtual)return;
  return enviarComando(statusAtual.motor!=='parado'?'parar':statusAtual.posicao==='recolhidas'?'estender':'recolher');
});
$('btn-stop').addEventListener('click',()=>enviarComando('parar'));
$('btn-clear-fault').addEventListener('click',()=>enviarComando('limpar'));
$('btn-clear-logs').addEventListener('click',()=>enviarComando('limpar_historico'));
$('check-auto').addEventListener('change',e=>enviarComando(e.target.checked?'automatico':'manual'));

mudarModo(false);refreshIcons();
(()=>{
  const b=$('btn-install-pwa');if(!b)return;
  let convite=null;
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();convite=e;b.classList.remove('hidden');});
  b.addEventListener('click',async()=>{if(!convite){alert('Use Instalar app no menu do navegador.');return;}const e=convite;convite=null;await e.prompt();});
  if('serviceWorker' in navigator&&window.isSecureContext){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
  }
})();
