import {createFileRoute,Navigate} from "@tanstack/react-router";
/** Indirizzo di prima: ora è una parte della pagina unica /staffaggi. */
export const Route=createFileRoute("/ancoraggio")({component:()=><Navigate to="/staffaggi" search={{}} replace/>});
