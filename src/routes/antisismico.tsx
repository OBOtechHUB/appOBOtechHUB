import {createFileRoute,Navigate} from "@tanstack/react-router";
/** Indirizzo di prima: ora è una parte della pagina unica /staffaggi. */
export const Route=createFileRoute("/antisismico")({component:()=><Navigate to="/staffaggi" search={{parte:"controventi" as const}} replace/>});
