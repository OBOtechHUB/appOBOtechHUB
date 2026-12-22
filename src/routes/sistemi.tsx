import {createFileRoute} from "@tanstack/react-router";
import {paginaHead} from "@/lib/head";
import {SistemiPage} from "@/pages/SistemiPage";
export const Route=createFileRoute("/sistemi")({head:()=>paginaHead("Sistemi antisismici OBO","Dal questionario del cliente al sistema di staffaggio antisismico verificato: modelli, misure, distinta e relazione.","Staffaggi e antisismico - OBO Hub"),component:SistemiPage});
