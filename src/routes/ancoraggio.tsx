import {createFileRoute} from "@tanstack/react-router";
import {paginaHead} from "@/lib/head";
import {AncoraggioPage} from "@/pages/AncoraggioPage";
export const Route=createFileRoute("/ancoraggio")({head:()=>paginaHead("Ancoraggio su calcestruzzo","Piastra con ancoranti e momenti: forze sugli ancoranti, verifiche EN 1992-4 statiche e sismiche, relazione Word.","Staffaggi e antisismico - OBO Hub"),component:AncoraggioPage});
