import Matter from 'matter-js'
import { depthOf, sizeOf, tank, packed, type Piece, type PileInput } from './pile-layout.ts'
const { Engine, Bodies, Body, Composite, Sleeping } = Matter

export function createPile(pieces: Piece[], aspect: number, still = false) {
  const { width, height } = tank(pieces, aspect, still)
  const engine = Engine.create({
    enableSleeping: true,
    positionIterations: 10,
    velocityIterations: 7,
  })
  engine.gravity.y = 0.96
  const wall = {
    isStatic: true,
    friction: 0.32,
    restitution: 0.21,
    collisionFilter: { category: 3 },
  }
  Composite.add(engine.world, [
    Bodies.rectangle(-50, height / 2, 100, height + 500, wall),
    Bodies.rectangle(width + 50, height / 2, 100, height + 500, wall),
    Bodies.rectangle(width / 2, height + 50, width + 200, 100, wall),
    Bodies.rectangle(width / 2, -190, width + 200, 100, wall),
  ])
  const bodies: Matter.Body[] = []
  const columns = Math.max(1, Math.floor(width / 124))
  let ticks = 0
  let rest = 0
  let holding = -1
  let targetX = 0
  let targetY = 0
  let sleeping = false
  // Shuffle lanes between rows rather than dropping the same format in a column.
  function spawn() {
    const lanes = Array.from({ length: columns }, (_, i) => i)
    for (let i = 0; i < columns && bodies.length < pieces.length; i++) {
      const lane = lanes.splice(Math.floor(Math.random() * lanes.length), 1)[0]
      const x = ((lane + 0.5) * width) / columns
      const y = -66 + Math.random() * 8
      const kind = pieces[bodies.length]
      const { w, h } = sizeOf(kind)
      const layer = depthOf(bodies.length)
      const bits = [1, 3, 2][layer]
      const options = {
        collisionFilter: { category: bits, mask: bits },
        angle: (Math.random() - 0.5) * 0.65,
        restitution: 0.21,
        friction: 0.43,
        frictionAir: 0.009,
        sleepThreshold: 60,
      }
      const body =
        kind === 'disc'
          ? Bodies.circle(x, y, w / 2, options, 20)
          : Bodies.rectangle(x, y, w, h, options)
      Body.setVelocity(body, { x: Math.random() * 7 - 3.5, y: 18 })
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.11)
      Composite.add(engine.world, body)
      bodies.push(body)
    }
  }
  function step() {
    if (sleeping) return
    if (bodies.length < pieces.length && ticks % 4 === 0) spawn()
    ticks++
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      if (i === holding) {
        Sleeping.set(b, false)
        const dx = targetX - b.position.x,
          dy = targetY - b.position.y
        const k = Math.min(0.34, 22 / Math.max(1, Math.hypot(dx, dy)))
        Body.setVelocity(b, { x: dx * k, y: dy * k })
      } else if (b.speed > 23) Body.setSpeed(b, 23)
    }
    Engine.update(engine, 1000 / 60)
    // The iterative solver can compress the bottom of a deep stack.
    // Project contacts on the three visible walls back inside the glass.
    for (const b of bodies) {
      if (
        b.isSleeping ||
        (b.position.y < height - 64 && b.position.x > 64 && b.position.x < width - 64)
      )
        continue
      let dx = 0,
        dy = 0
      for (const v of b.vertices) {
        if (v.x < 0) dx = Math.max(dx, -v.x)
        if (v.x > width) dx = Math.min(dx, width - v.x)
        dy = Math.min(dy, height - v.y)
      }
      if (dx || dy) Body.translate(b, { x: dx, y: dy })
    }
    if (bodies.length === pieces.length && holding < 0) {
      rest++
      if (rest > 360 || bodies.every((b) => b.isSleeping)) sleeping = true
    }
  }
  function input(msg: Exclude<PileInput, { type: 'start' }>) {
    if (msg.type === 'tick') {
      for (let i = 0; i < msg.steps && !sleeping; i++) step()
      return
    }
    sleeping = false
    rest = 0
    if (msg.type === 'pull') {
      holding = msg.index
      targetX = msg.x
      targetY = msg.y
      return
    }
    holding = -1
    for (const b of bodies) {
      Sleeping.set(b, false)
      const x = msg.direction * (5 + 11 * Math.random()) + (Math.random() - 0.5) * 12
      Body.setVelocity(b, { x, y: -13 - Math.random() * 13 })
      Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.36)
    }
  }
  function positions() {
    const points = new Float32Array(bodies.length * 3)
    for (let i = 0; i < bodies.length; i++) {
      points[i * 3] = bodies[i].position.x
      points[i * 3 + 1] = bodies[i].position.y
      points[i * 3 + 2] = bodies[i].angle
    }
    return points
  }
  if (still) {
    // Start with a quiet, packed shelf. Explicit interactions still enable physics.
    while (bodies.length < pieces.length) spawn()
    for (const { i, x, y } of packed(pieces, width)) {
      const b = bodies[i]
      Body.setAngle(b, 0)
      Body.setPosition(b, { x, y: height - y })
      Body.setVelocity(b, { x: 0, y: 0 })
      Body.setAngularVelocity(b, 0)
      Sleeping.set(b, true)
    }
    sleeping = true
  }
  return { input, positions, idle: () => sleeping }
}
