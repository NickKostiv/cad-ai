"use client";

import type { BuildResult, Dimension } from "@cad-ai/parts";
import { Line, OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import { Box3, BufferAttribute, BufferGeometry, MathUtils, Sphere, Vector3 } from "three";

type Props = { viewKey: number } & Pick<BuildResult, "mesh" | "dimensions">;

const fieldOfView = 38;
const viewDirection = new Vector3(0.75, 1, 0.7).normalize();

function createGeometries(mesh: BuildResult["mesh"]) {
  const surface = new BufferGeometry();
  surface.setAttribute("position", new BufferAttribute(new Float32Array(mesh.vertices), 3));
  surface.setAttribute("normal", new BufferAttribute(new Float32Array(mesh.normals), 3));
  surface.setIndex(mesh.triangles);
  const edges = new BufferGeometry();
  edges.setAttribute("position", new BufferAttribute(new Float32Array(mesh.edges), 3));
  return { surface, edges };
}

function frame({ mesh, dimensions }: Omit<Props, "viewKey">) {
  const box = new Box3().setFromArray(mesh.vertices);
  for (const { from, to } of dimensions) {
    box.expandByPoint(new Vector3(...from)).expandByPoint(new Vector3(...to));
  }
  const { center, radius } = box.getBoundingSphere(new Sphere());
  return { center, radius };
}

function Camera({ center, radius }: { center: Vector3; radius: number }) {
  const { width, height } = useThree((state) => state.size);
  const halfHeight = Math.tan(MathUtils.degToRad(fieldOfView / 2));
  const halfAngle = Math.atan(halfHeight * Math.min(1, width / height));
  const distance = (radius / Math.sin(halfAngle)) * 1.05;
  const position = center.clone().addScaledVector(viewDirection, distance);
  return (
    <>
      <PerspectiveCamera
        makeDefault
        position={position}
        up={[0, 0, 1]}
        fov={fieldOfView}
        near={radius / 100}
        far={radius * 40}
      />
      <OrbitControls makeDefault target={center} minDistance={radius} maxDistance={distance * 3} />
    </>
  );
}

function LabelPositions({ labels, dimensions }: { labels: RefObject<HTMLDivElement | null>; dimensions: Dimension[] }) {
  useFrame(({ camera, size }) => {
    dimensions.forEach(({ from, to }, index) => {
      const label = labels.current?.children[index];
      if (!(label instanceof HTMLElement)) return;
      const point = new Vector3(...from).lerp(new Vector3(...to), 0.5).project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    });
  });
  return null;
}

export function PartViewer({ viewKey, mesh, dimensions }: Props) {
  const { surface, edges } = useMemo(() => createGeometries(mesh), [mesh]);
  const { center, radius } = useMemo(() => frame({ mesh, dimensions }), [mesh, dimensions]);

  const labels = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      surface.dispose();
      edges.dispose();
    },
    [surface, edges],
  );

  return (
    <>
      <Canvas
        frameloop="demand"
        role="img"
        aria-label={`3D view of the part. ${dimensions.map((item) => `${item.label} ${item.valueMm} mm`).join(", ")}.`}
      >
        <Camera key={viewKey} center={center} radius={radius} />
        <hemisphereLight args={["#ffffff", "#8b979d", 2.2]} />
        <directionalLight position={[radius * 2, radius * 3, radius * 4]} intensity={2} />
        <mesh geometry={surface}>
          <meshStandardMaterial
            color="#aeb9be"
            metalness={0.25}
            roughness={0.55}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
          />
        </mesh>
        <lineSegments geometry={edges}>
          <lineBasicMaterial color="#26343c" />
        </lineSegments>
        {dimensions.map((dimension) => (
          <Line key={dimension.key} points={[[...dimension.from], [...dimension.to]]} color="#b4470f" lineWidth={1.5} />
        ))}
        <LabelPositions labels={labels} dimensions={dimensions} />
      </Canvas>
      <div className="dimensions" ref={labels} aria-hidden="true">
        {dimensions.map(({ key, label, valueMm }) => (
          <span key={key}>
            {label} {valueMm} mm
          </span>
        ))}
      </div>
    </>
  );
}
