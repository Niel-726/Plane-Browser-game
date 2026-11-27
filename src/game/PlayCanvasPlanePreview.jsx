import { useEffect, useRef, useState } from 'react'
import { AIRCRAFT } from '../config/aircraft.js'
import { useGameStore } from '../store.js'

function colorFromHex(Color, hex) {
  const value = Number.parseInt(hex.slice(1), 16)
  return new Color(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255)
}

function createMaterialWithRuntime(pc, color, { metalness = 0.3, gloss = 0.55 } = {}) {
  const material = new pc.StandardMaterial()
  material.diffuse = colorFromHex(pc.Color, color)
  material.metalness = metalness
  material.gloss = gloss
  material.update()
  return material
}

function addPartWithRuntime(pc, parent, name, type, material, position, scale, rotation = [0, 0, 0]) {
  const entity = new pc.Entity(name)
  entity.addComponent('render', { type, material, castShadows: true, receiveShadows: true })
  entity.setLocalPosition(...position)
  entity.setLocalScale(...scale)
  entity.setLocalEulerAngles(...rotation)
  parent.addChild(entity)
  return entity
}

function addLightWithRuntime(pc, app, name, color, intensity, rotation) {
  const light = new pc.Entity(name)
  light.addComponent('light', { type: 'directional', color: colorFromHex(pc.Color, color), intensity })
  light.setLocalEulerAngles(...rotation)
  app.root.addChild(light)
}

export default function PlayCanvasPlanePreview() {
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const [engineError, setEngineError] = useState('')
  const selectedAircraft = useGameStore((state) => state.selectedAircraft)
  const upgrades = useGameStore((state) => state.upgrades)
  const aircraft = AIRCRAFT[selectedAircraft] || AIRCRAFT[0]

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined

    let app
    let resizeObserver
    let update
    let onResize
    let disposed = false
    import('playcanvas').then((pc) => {
      if (disposed) return
      const { Application, Color, Entity, Vec3 } = pc
      const createMaterial = (...args) => createMaterialWithRuntime(pc, ...args)
      const addPart = (parent, ...args) => addPartWithRuntime(pc, parent, ...args)
      const addLight = (...args) => addLightWithRuntime(pc, ...args)
      try {
      const currentState = useGameStore.getState()
      const currentAircraft = AIRCRAFT[currentState.selectedAircraft] || AIRCRAFT[0]
      app = new Application(canvas, {
        graphicsDeviceOptions: { alpha: true, antialias: true },
        devtools: false,
      })
      app.scene.ambientLight = new Color(0.35, 0.4, 0.48)
      app.setCanvasFillMode(pc.FILLMODE_NONE)
      app.setCanvasResolution(pc.RESOLUTION_AUTO)

      const camera = new Entity('Hangar Camera')
      camera.addComponent('camera', {
        clearColor: new Color(0, 0, 0, 0),
        fov: 40,
        nearClip: 0.1,
        farClip: 100,
      })
      camera.setPosition(6, 3.5, 7.5)
      camera.lookAt(new Vec3(0, 0, 0))
      app.root.addChild(camera)
      addLight(app, 'Key Light', '#fff1db', 2.2, [42, 28, 0])
      addLight(app, 'Cool Fill', '#70dff2', 1.15, [18, 150, 0])

      const aircraftRoot = new Entity('Aircraft Preview')
      aircraftRoot.setLocalScale(1.1, 1.1, 1.1)
      app.root.addChild(aircraftRoot)

      const paint = createMaterial(currentAircraft.color, { metalness: 0.48, gloss: 0.72 })
      const wingPaint = createMaterial(currentAircraft.wing, { metalness: 0.42, gloss: 0.66 })
      const trim = createMaterial(currentAircraft.trim, { metalness: 0.35, gloss: 0.7 })
      const darkMetal = createMaterial('#334155', { metalness: 0.72, gloss: 0.78 })
      const glass = createMaterial('#75c8e8', { metalness: 0.45, gloss: 0.95 })
      const propeller = new Entity('Propeller')
      aircraftRoot.addChild(propeller)

      addPart(aircraftRoot, 'Fuselage', 'capsule', paint, [0, 0, 0], [0.72, 2.65, 0.68], [90, 0, 0])
      addPart(aircraftRoot, 'Nose Cowl', 'cylinder', darkMetal, [0, 0, -2.35], [0.64, 0.64, 0.65], [90, 0, 0])
      addPart(aircraftRoot, 'Canopy', 'sphere', glass, [0, 0.53, -0.48], [0.48, 0.34, 0.78])
      addPart(aircraftRoot, 'Left Wing', 'box', wingPaint, [-1.55, -0.18, 0.15], [2.4, 0.14, 1.35], [0, 0, -3])
      addPart(aircraftRoot, 'Right Wing', 'box', wingPaint, [1.55, -0.18, 0.15], [2.4, 0.14, 1.35], [0, 0, 3])
      addPart(aircraftRoot, 'Left Aileron', 'box', trim, [-1.55, -0.2, 0.72], [1.8, 0.06, 0.18], [0, 0, -3])
      addPart(aircraftRoot, 'Right Aileron', 'box', trim, [1.55, -0.2, 0.72], [1.8, 0.06, 0.18], [0, 0, 3])
      addPart(aircraftRoot, 'Left Tailplane', 'box', wingPaint, [-0.73, 0.05, 2.4], [1.15, 0.1, 0.58], [0, 0, -3])
      addPart(aircraftRoot, 'Right Tailplane', 'box', wingPaint, [0.73, 0.05, 2.4], [1.15, 0.1, 0.58], [0, 0, 3])
      addPart(aircraftRoot, 'Vertical Stabilizer', 'box', trim, [0, 0.42, 2.28], [0.14, 0.82, 0.6], [0, 0, -8])
      for (const side of [-1, 1]) {
        addPart(aircraftRoot, `Gear Strut ${side}`, 'cylinder', darkMetal, [side * 1.2, -0.66, -0.28], [0.07, 0.68, 0.07])
        addPart(aircraftRoot, `Gear Wheel ${side}`, 'cylinder', darkMetal, [side * 1.2, -0.94, -0.28], [0.12, 0.22, 0.22], [0, 0, 90])
        addPart(aircraftRoot, `Exhaust ${side}`, 'cylinder', darkMetal, [side * 0.44, -0.12, 1.42], [0.15, 0.275, 0.15], [90, 0, 0])
      }
      addPart(propeller, 'Spinner', 'cone', trim, [0, 0, -2.84], [0.23, 0.55, 0.23], [90, 0, 0])
      for (let blade = 0; blade < 3; blade++) {
        addPart(propeller, `Propeller Blade ${blade}`, 'box', darkMetal, [0, 0, -2.78], [0.12, 1.15, 0.045], [0, 0, blade * 120])
      }

      const guns = new Entity('Gun Upgrade')
      aircraftRoot.addChild(guns)
      for (const side of [-1, 1]) {
        addPart(guns, `Gun ${side}`, 'cylinder', darkMetal, [side * 2.08, -0.12, -0.2], [0.055, 0.725, 0.055], [90, 0, 0])
      }
      const armor = addPart(aircraftRoot, 'Armor Plating', 'box', darkMetal, [0, 0.3, 0.48], [0.9, 0.1, 1.25])
      const rockets = new Entity('Rocket Upgrade')
      aircraftRoot.addChild(rockets)
      for (const side of [-1, 1]) {
        addPart(rockets, `Rocket Pod ${side}`, 'cylinder', trim, [side * 1.5, -0.43, 0.25], [0.16, 0.625, 0.16], [90, 0, 0])
      }
      const engineUpgrade = new Entity('Engine Upgrade')
      aircraftRoot.addChild(engineUpgrade)
      for (const side of [-1, 1]) {
        addPart(engineUpgrade, `Engine Fairing ${side}`, 'cylinder', trim, [side * 0.78, -0.05, 1.9], [0.32, 0.35, 0.32], [90, 0, 0])
      }
      sceneRef.current = { Color, aircraftRoot, paint, wingPaint, trim, guns, armor, rockets, engineUpgrade, propeller }
      guns.enabled = currentState.upgrades.gun >= 1
      armor.enabled = currentState.upgrades.armor >= 1
      rockets.enabled = currentState.upgrades.rocket >= 1
      engineUpgrade.enabled = currentState.upgrades.engine >= 2

      let elapsed = 0
      update = (dt) => {
        elapsed += dt
        aircraftRoot.setLocalEulerAngles(0, 22 + Math.sin(elapsed * 0.18) * 3.5, Math.sin(elapsed * 0.7) * 0.85)
        aircraftRoot.setLocalPosition(0, Math.sin(elapsed * 1.5) * 0.12, 0)
        propeller.rotateLocal(0, 0, dt * 1440)
      }
      app.on('update', update)
      app.start()
      onResize = () => app?.resizeCanvas()
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(onResize)
        resizeObserver.observe(canvas.parentElement)
      } else {
        window.addEventListener('resize', onResize)
      }
      app.resizeCanvas()
      setEngineError('')
      } catch (error) {
      app?.destroy()
      app = undefined
      sceneRef.current = null
      console.error('Unable to initialize the PlayCanvas hangar preview.', error)
      if (!disposed) setEngineError('3D aircraft preview could not be initialized.')
      }
    }).catch((error) => {
      if (!disposed) {
        console.error('Unable to load the PlayCanvas engine for the hangar preview.', error)
        setEngineError('3D aircraft preview could not be loaded.')
      }
    })
    return () => {
      disposed = true
      resizeObserver?.disconnect()
      if (onResize) window.removeEventListener('resize', onResize)
      if (app && update) app.off('update', update)
      app?.destroy()
      sceneRef.current = null
    }
  }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    scene.paint.diffuse = colorFromHex(scene.Color, aircraft.color)
    scene.paint.update()
    scene.wingPaint.diffuse = colorFromHex(scene.Color, aircraft.wing)
    scene.wingPaint.update()
    scene.trim.diffuse = colorFromHex(scene.Color, aircraft.trim)
    scene.trim.update()
    scene.guns.enabled = upgrades.gun >= 1
    scene.armor.enabled = upgrades.armor >= 1
    scene.rockets.enabled = upgrades.rocket >= 1
    scene.engineUpgrade.enabled = upgrades.engine >= 2
  }, [aircraft, upgrades])

  return (
    <div className="absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="Rotating PlayCanvas aircraft preview" />
      {engineError && (
        <p role="status" className="absolute inset-x-4 top-1/2 z-10 -translate-y-1/2 text-center text-xs text-amber-100">
          {engineError}
        </p>
      )}
    </div>
  )
}
