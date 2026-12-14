import {createFileRoute} from "@tanstack/react-router";
import {paginaHead} from "@/lib/head";
import {AntincendioPage} from "@/pages/AntincendioPage";
export const Route=createFileRoute("/antincendio")({head:()=>paginaHead("Sopralluogo","Sopralluogo antincendio: foto di attraversamenti, compartimentazioni e canaline, con didascalia, note e vocali, anche senza rete.","Antincendio - OBO Hub"),component:AntincendioPage});
