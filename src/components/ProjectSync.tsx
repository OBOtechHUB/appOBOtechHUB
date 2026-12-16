import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth";
import { useAttivo, snapshot, leggiAttivo,caricaSnapshot,impostaAttivo } from "@/lib/statoProgetto";
import { salvaProgetto,leggiProgetto } from "@/lib/progetti.functions";
import {supabase} from "@/integrations/supabase/client";
import { modificatoDopoEmissione } from "@/calcoli/progetto/revisioni";
export const AUTOSAVE_MS = 5000;
let salvataggio: Promise<void> | null = null;
export async function salvaAttivo():Promise<void> {
  const attivo=leggiAttivo();if(!attivo)return;
  if(salvataggio){await salvataggio;if(leggiAttivo()!==attivo)return;return salvaAttivo();}
  const dati=snapshot(),serializzato=JSON.stringify(dati);if(serializzato===attivo.salvato)return;
  // progetto emesso modificato: non si salva finché non si apre la revisione successiva o si annullano le modifiche
  if(modificatoDopoEmissione(dati.esteso?.emissione,dati))return;
  const job=(async()=>{const {data}=await supabase.auth.getUser();if(!data.user||leggiAttivo()!==attivo)throw new Error("Sessione o progetto cambiati.");if(data.user.id!==attivo.proprietario){attivo.salvato=serializzato;return;}/* progetto di un collega aperto in sola lettura: le modifiche non si salvano */await salvaProgetto({data:{id:attivo.id,codice:attivo.codice,nome:dati.edificio.nomeProgetto||attivo.nome,comune:dati.edificio.comune,dati}});attivo.salvato=serializzato;})();
  salvataggio=job;try{await job;}finally{if(salvataggio===job)salvataggio=null;}
  if(leggiAttivo()===attivo&&JSON.stringify(snapshot())!==serializzato)await salvaAttivo();
}
// stato del salvataggio automatico, mostrato nella barra in alto
let statoSalvataggio="";const ascoltaStato=new Set<()=>void>();
function setStato(v:string){statoSalvataggio=v;ascoltaStato.forEach((f)=>f());}
// apertura del progetto in corso (ricarico della pagina): la fascia del progetto lo dice, invece di mostrare «nessun progetto»
let apertura=false;const ascoltaApertura=new Set<()=>void>();
function setApertura(v:boolean){if(apertura===v)return;apertura=v;ascoltaApertura.forEach((f)=>f());}
export function useApertura(){return useSyncExternalStore((f)=>{ascoltaApertura.add(f);return()=>ascoltaApertura.delete(f);},()=>apertura,()=>false);}
export function useStatoSalvataggio(){return useSyncExternalStore((f)=>{ascoltaStato.add(f);return()=>ascoltaStato.delete(f);},()=>statoSalvataggio,()=>"");}
/** Caricamento del progetto attivo e salvataggio automatico (nessuna interfaccia: lo stato appare nella barra in alto). */
export function ProjectSync(){
  const {user}=useAuth(); const attivo=useAttivo(); const stato=useStatoSalvataggio();
  const salva=salvaProgetto;
  const idAttivo=attivo?.id;
  useEffect(()=>{setStato("");},[idAttivo]); // lo stato del salvataggio è del progetto aperto: cambiando progetto riparte
  useEffect(()=>{if(!user||attivo)return;const raw=sessionStorage.getItem("lps-progetto-attivo");if(!raw)return;try{const saved=JSON.parse(raw) as {id:string;proprietario:string};if(saved.proprietario!==user.id){sessionStorage.removeItem("lps-progetto-attivo");return;}let cancelled=false;setApertura(true);setStato("");void leggiProgetto({data:{id:saved.id}}).finally(()=>setApertura(false)).then((p)=>{if(cancelled||leggiAttivo())return;/* nel frattempo è stato aperto un altro progetto: non si sovrascrive */caricaSnapshot(p.dati, p.nome);impostaAttivo({id:p.id,nome:p.nome,codice:p.codice,proprietario:user.id,salvato:JSON.stringify(snapshot())});}).catch(()=>{sessionStorage.removeItem("lps-progetto-attivo");setStato("Progetto non disponibile.");});return()=>{cancelled=true;};}catch{sessionStorage.removeItem("lps-progetto-attivo");return;}},[user,attivo]);
  useEffect(()=>{if(!user||!attivo||attivo.proprietario!==user.id)return;
    const timer=setInterval(()=>{const a=leggiAttivo();if(!a||a.proprietario!==user.id)return;const dati=snapshot();const serialized=JSON.stringify(dati);if(serialized===a.salvato)return;
      if(modificatoDopoEmissione(dati.esteso?.emissione,dati)){setStato("Salvataggio sospeso: progetto emesso");return;}
      setStato("Salvataggio…");void salvaAttivo().then(()=>setStato(`Salvato alle ${new Date().toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}`)).catch((e:unknown)=>setStato(`Salvataggio non riuscito: ${e instanceof Error&&e.message?e.message.slice(0,200):"riprova"}`));
    },AUTOSAVE_MS);return()=>clearInterval(timer);
  },[user,attivo,salva]);
  // salvataggio fallito: avviso ben visibile (nella barra in alto il testo è piccolo e si perde)
  if(!attivo||!stato.startsWith("Salvataggio non riuscito"))return null;
  return <div role="alert" className="fixed bottom-24 left-3 z-[9998] max-w-[min(92vw,440px)] rounded-lg border-2 border-destructive bg-card px-3 py-2 text-sm text-card-foreground shadow-xl md:bottom-3"><strong>«{attivo.nome}» non si salva.</strong> {stato}. Le ultime modifiche restano solo in questa scheda del browser.</div>;
}
