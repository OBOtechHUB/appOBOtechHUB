/**
 * App «Staffaggi e antisismico»: una pagina sola (Marco 22/12/2026: «integra in una sola»). In alto cliente e sito,
 * comuni a tutto; sotto, in linguette, sistemi antisismici, staffaggi con distinta e controventi; il fissaggio al calcestruzzo è un riquadro dentro il sistema.
 */
import { useNavigate, useSearch } from "@tanstack/react-router";
import { PageTitle } from "@/components/PageTitle";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SitoComune } from "@/components/staffaggi/SitoComune";
import { ParteSistemi } from "@/components/staffaggi/ParteSistemi";
import { ParteStaffaggi } from "@/components/staffaggi/ParteStaffaggi";
import { ParteControventi } from "@/components/staffaggi/ParteControventi";
import type { ParteStaffaggi as Parte } from "@/lib/sitoSismico";

export function StaffaggiPage() {
  const { parte = "sistemi" } = useSearch({ from: "/staffaggi" }), naviga = useNavigate();
  const vai = (p: Parte) => void naviga({ to: "/staffaggi", search: p === "sistemi" ? {} : { parte: p }, replace: true, resetScroll: false });
  return <main className="mx-auto max-w-7xl px-4 py-6">
    <PageTitle titolo="Staffaggi e antisismico" indietro={false} />
    <SitoComune onLetto={() => vai("sistemi")} />
    <Tabs value={parte} onValueChange={(v) => vai(v as Parte)} className="mt-5">
      <TabsList><TabsTrigger value="sistemi">Sistemi antisismici</TabsTrigger><TabsTrigger value="staffaggi">Staffaggi e distinta</TabsTrigger><TabsTrigger value="controventi">Controventi</TabsTrigger></TabsList>
      <TabsContent value="sistemi"><ParteSistemi /></TabsContent>
      <TabsContent value="staffaggi"><ParteStaffaggi vai={vai} /></TabsContent>
      <TabsContent value="controventi"><ParteControventi /></TabsContent>
    </Tabs>
  </main>;
}
