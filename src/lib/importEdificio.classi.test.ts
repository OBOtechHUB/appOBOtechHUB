import { describe, expect, it } from "vitest";
import { fuoriInvolucro, nomeClasseIfc } from "./importEdificio";

describe("parti di un IFC per classe", () => {
  it("dà un nome italiano alle classi dell'edificio e unisce le varianti", () => {
    expect(nomeClasseIfc("IFCWALL")).toBe("Pareti");
    expect(nomeClasseIfc("IfcWallStandardCase")).toBe("Pareti");
    expect(nomeClasseIfc("IFCSLAB")).toBe("Solai e coperture piane");
    expect(nomeClasseIfc("IFCRAILING")).toBe("Parapetti e ringhiere");
    expect(nomeClasseIfc("IFCROOF")).toBe("Tetti");
  });
  it("raggruppa gli impianti in una sola voce", () => {
    for (const c of ["IFCFLOWSEGMENT", "IFCFLOWTERMINAL", "IFCDISTRIBUTIONELEMENT", "IFCPIPESEGMENT", "IFCDUCTFITTING", "IFCAIRTERMINAL", "IFCLIGHTFIXTURE", "IFCSANITARYTERMINAL", "IFCPUMP"])
      expect(nomeClasseIfc(c)).toBe("Impianti (tubi, canali, apparecchi)");
  });
  it("lascia leggibile una classe che non conosce", () => {
    expect(nomeClasseIfc("IFCQUALCOSADINUOVO")).toBe("Ifc QUALCOSADINUOVO");
  });
  it("«Solo involucro» toglie terreno, arredi, locali, fondazioni; tiene tetti, pareti, parapetti, elementi generici e gli impianti (quelli sul tetto vanno protetti)", () => {
    for (const c of ["IFCSITE", "IFCGEOGRAPHICELEMENT", "IFCFURNISHINGELEMENT", "IFCSPACE", "IFCFOOTING", "IFCPILE", "IFCREINFORCINGBAR"]) expect(fuoriInvolucro(c)).toBe(true);
    for (const c of ["IFCROOF", "IFCSLAB", "IFCWALL", "IFCRAILING", "IFCCURTAINWALL", "IFCBUILDINGELEMENTPROXY", "IFCCOLUMN", "IFCCHIMNEY", "IFCFLOWSEGMENT", "IFCFLOWTERMINAL", "IFCUNITARYEQUIPMENT"]) expect(fuoriInvolucro(c)).toBe(false);
  });
});
