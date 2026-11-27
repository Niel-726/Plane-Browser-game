import { Suspense, useEffect, useMemo } from 'react'
import { Detailed, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import AircraftModel from './AircraftModel.jsx'
import ModelAssetBoundary from './ModelAssetBoundary.jsx'
import { upgradeModelMaterials } from './quality.js'
import { AIRCRAFT_ASSETS, LOD_DISTANCES, LOD_ENABLED, aircraftAssetUrl, hasPbrAsset } from './aircraftAssets.js'

// One exported glTF level. SkeletonUtils keeps any animated parts intact, and
// the same normalisation/rotation as the shipped importer keeps scale identical
// to the procedural airframe so LOD swaps do not jump.
function PbrLevel({ aircraftId, level, controlRefs }) {
  const url = aircraftAssetUrl(aircraftId, level)
  const { scene } = useGLTF(url)
  const model = useMemo(() => {
    const clone = cloneSkeleton(scene)
    clone.updateWorldMatrix(true, true)
    const bounds = new THREE.Box3().setFromObject(clone)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    const max = Math.max(size.x, size.y, size.z)
    if (Number.isFinite(max) && max > 0) {
      const scale = 8 / max
      clone.scale.setScalar(scale)
      clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale)
    }
    return clone
  }, [scene, url])

  useEffect(() => {
    upgradeModelMaterials(model, {
      envMapIntensity: level === 0 ? 1.8 : 1.4,
      roughnessFloor: level === 0 ? 0.14 : 0.22,
      clearcoat: level === 0 ? 0.22 : 0,
    })
    // PBR levels own their own geometry; the shared procedural control-surface
    // refs must not keep pointing at an unmounted LOD.
    for (const ref of controlRefs) if (ref) ref.current = null
    return () => { for (const ref of controlRefs) if (ref) ref.current = null }
  }, [model, level, controlRefs])

  return (
    <group rotation={[0, Math.PI, 0]}>
      <primitive object={model} dispose={null} />
    </group>
  )
}

// Selects the per-airframe PBR LOD chain when assets exist and ?lod is set.
// Otherwise the sculpted procedural airframe is rendered exactly as before.
export default function AircraftRenderer(props) {
  const id = props.aircraft?.id ?? 0
  const controlRefs = useMemo(
    () => [props.propRef, props.elevRef, props.rudderRef, props.flapL, props.flapR],
    [props.propRef, props.elevRef, props.rudderRef, props.flapL, props.flapR],
  )
  if (!LOD_ENABLED || !hasPbrAsset(id) || !AIRCRAFT_ASSETS[id]?.lod1) {
    return <AircraftModel {...props} />
  }
  return (
    <ModelAssetBoundary fallback={<AircraftModel {...props} />}>
      <Suspense fallback={<AircraftModel {...props} />}>
        <Detailed distances={LOD_DISTANCES} hysteresis={0.1}>
          <PbrLevel aircraftId={id} level={0} controlRefs={controlRefs} />
          <PbrLevel aircraftId={id} level={1} controlRefs={controlRefs} />
          <AircraftModel {...props} />
        </Detailed>
      </Suspense>
    </ModelAssetBoundary>
  )
}
