/** Un modello 3D OBO decifrato: si ruota con il mouse. */
import { useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Box3, DoubleSide, Mesh, MeshStandardMaterial, Vector3, type Group } from "three";
import { apriModello } from "@/lib/modelliObo";

export default function VistaModello({ id }: { id: string }) {
  const [g, setG] = useState<Group | null>(null), [err, setErr] = useState("");
  useEffect(() => {
    let vivo = true; setG(null); setErr("");
    apriModello(id).then((b) => new GLTFLoader().parseAsync(b, "")).then((x) => {
      if (!vivo) return;
      const m = new MeshStandardMaterial({ color: "#7694A4", metalness: 0.45, roughness: 0.45, side: DoubleSide });
      x.scene.traverse((o) => { if (o instanceof Mesh) { if (!o.geometry.attributes["normal"]) o.geometry.computeVertexNormals(); o.material = m; } });
      // al centro e tutto alla stessa grandezza, qualunque sia la misura del pezzo
      const q = new Box3().setFromObject(x.scene), c = q.getCenter(new Vector3()), k = 1.7 / (q.getSize(new Vector3()).length() || 1);
      x.scene.scale.multiplyScalar(k); x.scene.position.sub(c).multiplyScalar(k);
      setG(x.scene);
    }, (e: Error) => vivo && setErr(e.message));
    return () => { vivo = false; };
  }, [id]);
  return <div className="h-[380px] w-full rounded-[4px] border bg-[#E4EBED] dark:bg-[#282A31]">
    {err ? <p className="p-6 text-sm text-[#b3261e]">{err}</p> : !g ? <p className="p-6 text-sm text-muted-foreground">Apro il modello…</p>
      : <Canvas key={id} camera={{ position: [1.7, 1.2, 1.7], fov: 38, near: 0.01, far: 100 }} dpr={[1, 2]}><ambientLight intensity={1} /><directionalLight position={[3, 5, 2]} intensity={2} /><directionalLight position={[-3, 1, -2]} intensity={0.8} /><primitive object={g} /><OrbitControls makeDefault enableDamping={false} /></Canvas>}
  </div>;
}
