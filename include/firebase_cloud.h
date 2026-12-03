#pragma once
// R6: monitoramento E comandos remotos via Firebase REST + Authentication.
// Todas as requisicoes HTTPS ocorrem no core 0; o motor permanece no loop(core 1).
// Nunca aplicar comando dentro da tarefa de rede.
#ifdef VARAL_HOST_TEST
struct CloudComando { char id[64]; char acao[24]; };
inline void iniciarFirebaseCloud(const String&) {}
inline void enfileirarFirebaseCloud(const String&,const String&,uint32_t) {}
inline bool obterComandoFirebase(CloudComando&) { return false; }
inline void responderComandoFirebase(const String&,const String&,bool,const String&) {}
#else
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include "secrets.h"
#include "firebase_public.h"
#include "firebase_ca.h"

struct CloudComando { char id[64]; char acao[24]; };
struct CloudResposta { char id[64]; char acao[24]; bool ok; char msg[240]; };
struct CloudPacote { char status[1200]; char eventos[4800]; uint32_t sequencia; };
static QueueHandle_t filaFirebaseStatus = nullptr;
static QueueHandle_t filaFirebaseComandos = nullptr;
static QueueHandle_t filaFirebaseRespostas = nullptr;
static bool firebaseLigado = false;
static char firebaseBootId[40] = {};

static String jsonCampoFirebase(const String& corpo,const char* chave) {
  DynamicJsonDocument doc(4096);
  if (deserializeJson(doc,corpo)) return "";
  return doc[chave].as<String>();
}
static String jsonEscFirebase(const String& original) {
  String out; out.reserve(original.length()+8);
  for (size_t i=0;i<original.length();i++) {
    const char c=original[i];
    if(c=='"'||c=='\\'){out+='\\';out+=c;}
    else if(c=='\n'||c=='\r')out+=' ';
    else if((uint8_t)c>=0x20)out+=c;
  }
  return out;
}
static int requestFirebase(const String& url,const String& metodo,const String& corpo,String* resposta) {
  WiFiClientSecure tls;
  tls.setCACert(FIREBASE_ROOT_CAS); // nunca desativar validacao TLS
  tls.setTimeout(3500);
  HTTPClient http;
  http.setTimeout(3500);
  if(!http.begin(tls,url))return -1;
  if(metodo!="GET")http.addHeader("Content-Type","application/json");
  const int codigo = metodo=="GET" ? http.GET() : metodo=="POST" ? http.POST(corpo) :
    metodo=="PATCH" ? http.sendRequest("PATCH",corpo) : http.PUT(corpo);
  if (resposta && codigo > 0) *resposta = http.getString();
  if (codigo < 0) {
    char erroTLS[160] = {};
    tls.lastError(erroTLS, sizeof(erroTLS));
    Serial.printf("[Firebase] Falha HTTPS (HTTP %d): %s\n", codigo,
                  http.errorToString(codigo).c_str());
    Serial.printf("[Firebase] Erro TLS: %s\n", erroTLS);
    // Em caso de erro X509, verifique data UTC e certificados em firebase_ca.h.
  }
  http.end();
  return codigo;
}
static String autenticarFirebase() {
  const String corpo = String("{\"email\":\"")+jsonEscFirebase(FIREBASE_EMAIL_DISPOSITIVO)+
    "\",\"password\":\""+jsonEscFirebase(FIREBASE_SENHA_DISPOSITIVO)+"\",\"returnSecureToken\":true}";
  String resposta;
  const int code=requestFirebase(String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=")+
    FIREBASE_API_KEY,"POST",corpo,&resposta);
  if(code!=200){Serial.printf("[Firebase] Falha ao autenticar (HTTP %d).\n",code);return "";}
  return jsonCampoFirebase(resposta,"idToken");
}
static String comHorarioServidor(const String& json) {
  if(!json.endsWith("}"))return json;
  return json.substring(0,json.length()-1)+",\"atualizado_em\":{\".sv\":\"timestamp\"}}";
}
static String urlFirebase(const String& caminho,const String& token) {
  return String(FIREBASE_DATABASE_URL)+"/dispositivos/"+FIREBASE_DEVICE_ID+"/"+caminho+".json?auth="+token;
}
static void tarefaFirebase(void*) {
  String token;
  uint32_t autenticadoEm=0,ultimoStatus=0,ultimoPoll=0,ultimaSeq=UINT32_MAX;
  String ultimoComandoVisto;
  static CloudPacote pacote{}; // evitar ~6 KB na stack da tarefa
  CloudResposta pendente{};
  bool temPendente=false;
  bool horarioExibido=false;
  uint32_t ultimoAvisoNtp=0;
  for(;;){
    vTaskDelay(pdMS_TO_TICKS(100));
    if(WiFi.status()!=WL_CONNECTED)continue;
    const time_t horarioAtual=time(nullptr);
    if(horarioAtual<1700000000){
      if(millis()-ultimoAvisoNtp>=10000){
        ultimoAvisoNtp=millis();
        Serial.println("[Firebase] Aguardando hora correta via NTP...");
      }
      continue;
    }
    if(!horarioExibido){
      Serial.printf("[Firebase] Hora UTC (NTP): %s",ctime(&horarioAtual));
      horarioExibido=true;
    }
    const uint32_t agora=millis();
    if(!token.length() || (uint32_t)(agora-autenticadoEm)>45UL*60UL*1000UL){
      token=autenticarFirebase();autenticadoEm=millis();
      if(!token.length()){vTaskDelay(pdMS_TO_TICKS(5000));continue;}
    }
    if(!temPendente && xQueueReceive(filaFirebaseRespostas,&pendente,0)==pdTRUE)temPendente=true;
    if(temPendente){
      DynamicJsonDocument doc(600);
      doc["id"]=pendente.id; doc["acao"]=pendente.acao;doc["ok"]=pendente.ok;
      doc["msg"]=pendente.msg;
      JsonObject ts=doc.createNestedObject("concluido_em");ts[".sv"]="timestamp";
      String json;serializeJson(doc,json);
      int cod=requestFirebase(urlFirebase("resposta",token),"PUT",json,nullptr);
      if(cod>=200&&cod<300)temPendente=false;
      else {
        if(cod==401||cod==403)token="";
        Serial.printf("[Firebase] Resposta pendente (HTTP %d).\n",cod);
        continue;
      }
    }
    if((uint32_t)(agora-ultimoPoll)>=FIREBASE_COMANDO_POLL_MS){
      ultimoPoll=agora;
      String corpo;
      int code=requestFirebase(urlFirebase("comando",token),"GET","",&corpo);
      if(code==401||code==403){token="";Serial.printf("[Firebase] Sem acesso a comandos: HTTP %d.\n",code);continue;}
      if(code==200 && corpo.length()>=2 && corpo!="null"){
        DynamicJsonDocument doc(768);
        if(!deserializeJson(doc,corpo)){
          const String id=doc["id"].as<String>();
          const String acao=doc["acao"].as<String>();
          const String boot=doc["boot_id"].as<String>();
          const uint64_t criadoEm=doc["criado_em"].as<uint64_t>();
          const uint64_t criadoCliente=doc["criado_em_cliente"].as<uint64_t>();
          const uint64_t servidorAgora=(uint64_t)time(nullptr)*1000ULL;
          const bool recente=criadoEm>0 && criadoCliente>0 &&
            criadoEm<=servidorAgora+10000ULL && servidorAgora<=criadoEm+FIREBASE_COMANDO_MAX_IDADE_MS &&
            criadoCliente<=servidorAgora+10000ULL && servidorAgora<=criadoCliente+FIREBASE_COMANDO_MAX_IDADE_MS;
          if(id.length()>=8 && id.length()<sizeof(CloudComando::id) &&
             acao.length()>0 && acao.length()<sizeof(CloudComando::acao) &&
             boot==firebaseBootId && recente && id!=ultimoComandoVisto){
            CloudComando comando{};
            id.toCharArray(comando.id,sizeof(comando.id));
            acao.toCharArray(comando.acao,sizeof(comando.acao));
            if(xQueueSend(filaFirebaseComandos,&comando,0)==pdTRUE){
              ultimoComandoVisto=id;
              Serial.println("[Firebase] Comando novo encaminhado ao loop de seguranca.");
            }
          }
        }
      }else if(code!=200){Serial.printf("[Firebase] Consulta comandos HTTP %d.\n",code);}
    }
    if(xQueueReceive(filaFirebaseStatus,&pacote,0)==pdTRUE){
      const int cod=requestFirebase(urlFirebase("status",token),"PUT",comHorarioServidor(pacote.status),nullptr);
      if(cod==401||cod==403){token="";Serial.printf("[Firebase] Sem acesso ao status: HTTP %d.\n",cod);continue;}
      if(cod>=200&&cod<300 && pacote.sequencia!=ultimaSeq){
        const int ecode=requestFirebase(urlFirebase("eventos",token),"PUT",pacote.eventos,nullptr);
        if(ecode>=200&&ecode<300)ultimaSeq=pacote.sequencia;
      }
      if(cod<200||cod>=300)Serial.printf("[Firebase] Status pendente: HTTP %d.\n",cod);
    }
  }
}
inline void iniciarFirebaseCloud(const String& bootId) {
  if(!WIFI_CASA_SSID[0]||!FIREBASE_EMAIL_DISPOSITIVO[0]||!FIREBASE_SENHA_DISPOSITIVO[0]) {
    Serial.println("[Firebase] Configure Wi-Fi e conta do DISPOSITIVO em include/secrets.h");
    return;
  }
  bootId.toCharArray(firebaseBootId,sizeof(firebaseBootId));
  filaFirebaseStatus=xQueueCreate(1,sizeof(CloudPacote));
  filaFirebaseComandos=xQueueCreate(1,sizeof(CloudComando));
  filaFirebaseRespostas=xQueueCreate(4,sizeof(CloudResposta));
  if(!filaFirebaseStatus||!filaFirebaseComandos||!filaFirebaseRespostas){
    Serial.println("[Firebase] Memoria insuficiente para filas; sem controle remoto.");return;
  }
  configTime(0,0,"time.google.com","pool.ntp.org");
  if(xTaskCreatePinnedToCore(tarefaFirebase,"firebase-remoto",16384,nullptr,1,nullptr,0)!=pdPASS){
    Serial.println("[Firebase] Nao foi possivel iniciar tarefa remota.");return;
  }
  firebaseLigado=true;
  Serial.println("[Firebase] Comunicacao remota iniciada (HTTPS, Auth, comandos temporarios).");
}
inline void enfileirarFirebaseCloud(const String& status,const String& eventos,uint32_t seq){
  if(!firebaseLigado)return;
  static CloudPacote pacote{};
  status.toCharArray(pacote.status,sizeof(pacote.status));
  eventos.toCharArray(pacote.eventos,sizeof(pacote.eventos));
  pacote.sequencia=seq;
  xQueueOverwrite(filaFirebaseStatus,&pacote);
}
inline bool obterComandoFirebase(CloudComando& comando) {
  return firebaseLigado&&xQueueReceive(filaFirebaseComandos,&comando,0)==pdTRUE;
}
inline void responderComandoFirebase(const String& id,const String& acao,bool ok,const String& msg){
  if(!firebaseLigado)return;
  CloudResposta resposta{};
  id.toCharArray(resposta.id,sizeof(resposta.id));
  acao.toCharArray(resposta.acao,sizeof(resposta.acao));
  resposta.ok=ok;msg.toCharArray(resposta.msg,sizeof(resposta.msg));
  // Nao bloquear o controle principal nem para confirmar a resposta.
  xQueueSend(filaFirebaseRespostas,&resposta,0);
}
#endif
