import {createFileRoute} from "@tanstack/react-router";
import {paginaHead} from "@/lib/head";
import {StaffaggiPage} from "@/pages/StaffaggiPage";
export const Route=createFileRoute("/staffaggi")({head:()=>paginaHead("Staffaggi e antisismico","Dal questionario del cliente allo staffaggio OBO: tipologie, canali, carichi, verifica sismica, distinta e relazione.","Staffaggi e antisismico - OBO Hub"),component:StaffaggiPage});
