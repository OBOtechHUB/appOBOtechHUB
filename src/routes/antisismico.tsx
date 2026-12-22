import {createFileRoute} from "@tanstack/react-router";
import {paginaHead} from "@/lib/head";
import {AntisismicoPage} from "@/pages/AntisismicoPage";
export const Route=createFileRoute("/antisismico")({head:()=>paginaHead("Calcolo dei controventi","Azione sismica sugli impianti (NTC 2018): forza sismica, controventi, disposizione e carichi sugli ancoranti, con relazione Word.","Staffaggi e antisismico - OBO Hub"),component:AntisismicoPage});
