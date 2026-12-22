import {createFileRoute,Navigate} from "@tanstack/react-router";
/** Indirizzo di prima: ora è tutto nella pagina unica /staffaggi. */
export const Route=createFileRoute("/antisismico")({component:()=><Navigate to="/staffaggi" replace/>});
