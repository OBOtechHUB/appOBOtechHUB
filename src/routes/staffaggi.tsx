import {createFileRoute} from "@tanstack/react-router";
import {paginaHead} from "@/lib/head";
import {StaffaggiPage} from "@/pages/StaffaggiPage";
import type {ParteStaffaggi} from "@/lib/sitoSismico";
const PARTI:readonly unknown[]=["staffaggi","controventi"];
export const Route=createFileRoute("/staffaggi")({
  validateSearch:(s:Record<string,unknown>):{parte?:ParteStaffaggi}=>PARTI.includes(s["parte"])?{parte:s["parte"] as ParteStaffaggi}:{},
  head:()=>paginaHead("Staffaggi e antisismico","Dal questionario del cliente allo staffaggio OBO: sistemi antisismici, carichi, controventi, ancoraggio, distinta e relazioni.","Staffaggi e antisismico - OBO Hub"),component:StaffaggiPage});
