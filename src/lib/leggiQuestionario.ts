/** Legge il questionario antisismico OBO (PDF compilabile) nel browser: niente viene inviato fuori. */
import { daCampiPdf, type CampiPdf, type Questionario } from "@/calcoli/staffaggi/questionario";

export async function leggiQuestionario(file: File): Promise<Questionario> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, campi: CampiPdf = {};
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const note = (await (await doc.getPage(i)).getAnnotations()) as { fieldName?: string; fieldValue?: unknown; checkBox?: boolean }[];
      for (const a of note) if (a.fieldName) campi[a.fieldName] = a.checkBox ? !!a.fieldValue && a.fieldValue !== "Off" : Array.isArray(a.fieldValue) ? String(a.fieldValue[0] ?? "") : typeof a.fieldValue === "string" ? a.fieldValue : null;
    }
  } finally { void doc.destroy(); }
  const q = daCampiPdf(campi);
  if (!q) throw new Error("Questo PDF non è il questionario antisismico OBO compilabile (se è stampato o scansionato, compilare i campi a mano).");
  return q;
}
