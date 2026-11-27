import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Shared geometry and material across ALL bursts — zero per-burst allocations
const _boxGeo = new THREE.BoxGeometry(1, 1, 1)
const _matCache = new Map()
function burstMat(color) {
  if (!_matCache.has(color)) {
    _matCache.set(color, new THREE.MeshBasicMaterial({ color }))
  }
  return _matCache.get(color)
}

const _m4 = new THREE.Matrix4()
const _pos = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _scl = new THREE.Vector3()

export default function ParticleBurst({ burst, onDone }) {
  const meshRef = useRef()
  const age = useRef(0)
  const doneRef = useRef(false)

  const particles = useMemo(() => {
    const n = burst.count || 12
    return Array.from({ length: n }, () => ({
      vel: new THREE.Vector3((Math.random() - 0.5) * 22, Math.random() * 14 - 2, (Math.random() - 0.5) * 22),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      size: 0.25 + Math.random() * 0.5,
      pos: burst.origin.clone(),
    }))
  }, [burst.id, burst.origin])

  useFrame((_, dt) => {
    age.current += dt
    const mesh = meshRef.current
    if (!mesh) return
    particles.forEach((p, i) => {
      p.vel.y -= 18 * dt
      p.pos.addScaledVector(p.vel, dt)
      p.rot.x += p.rot.x * dt * 0.5 // just drift the stored euler values
      const lifeRatio = Math.max(0, 1 - age.current / 0.7)
      const s = Math.max(0.001, lifeRatio * p.size)
      _scl.set(s, s, s)
      _pos.copy(p.pos)
      _q.setFromEuler(p.rot)
      _m4.compose(_pos, _q, _scl)
      mesh.setMatrixAt(i, _m4)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (age.current > 0.75 && !doneRef.current) {
      doneRef.current = true
      onDone(burst.id)
    }
  })

  return (
    <instancedMesh ref={meshRef} args={[_boxGeo, burstMat(burst.color), particles.length]}>
    </instancedMesh>
  )
}
