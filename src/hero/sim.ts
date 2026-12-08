// A small half-court simulation drawn like a computer-vision overlay: tracked players with ID boxes
// and trails, a ball and rim detector, and a court mapped in perspective. Visitors can grab the ball
// (mouse, touch, or their hand through the webcam) and flick it at the rim.
//
// Court units are feet: x 0..50 across, y 0 (half-court line, nearest the camera) to 47 (baseline).

export const HOOP = { x: 25, y: 41.75, h: 10 }
const D = 45 // camera distance behind the half-court line
const Y_NEAR = 12 // court line at the bottom edge of the view (the camera frames the half near the hoop)
const ARC_R = 23.75

type Vec3 = { x: number; y: number; h: number }
type Player = {
  id: number
  team: 0 | 1
  x: number
  y: number
  tx: number
  ty: number
  speed: number
  trail: { x: number; y: number }[]
  mark?: number
  seed: number
}
type Flight = {
  from: Vec3
  to: Vec3 | number // a point, or a player index (followed while in the air)
  t: number
  dur: number
  arc: number
  kind: 'pass' | 'shot' | 'drop' | 'loose'
  made?: boolean
  pts?: number
  byUser?: boolean
}
type Popup = { text: string; x: number; y: number; t: number; good: boolean }

export type SimStats = { shots: number; points: number; youMade: number; youShots: number }

export type Pointer = { x: number; y: number; down: boolean; source: 'mouse' | 'touch' | 'hand' }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export class CourtSim {
  W = 0
  H = 0
  private kx = 1
  private ky = 1
  private hy = 0
  private players: Player[] = []
  private holder = 0
  private flight: Flight | null = null
  private ball: Vec3 = { x: 25, y: 20, h: 3 }
  private ballTrail: { x: number; y: number }[] = []
  private nextAction = 1.5
  private time = 0
  private popups: Popup[] = []
  private grabbed = false
  private grabSamples: { x: number; y: number; t: number }[] = []
  private ballScreen = { x: 0, y: 0 }
  private lastUser = -10
  pointer: Pointer | null = null
  stats: SimStats = { shots: 0, points: 0, youMade: 0, youShots: 0 }
  calm: boolean
  onStats?: (s: SimStats) => void

  constructor(calm = false) {
    this.calm = calm
    const spots = [
      [25, 19], [7, 30], [43, 31], [13, 40], [37, 41],
    ]
    for (let i = 0; i < 10; i++) {
      const team = (i < 5 ? 0 : 1) as 0 | 1
      const s = spots[i % 5]
      const p: Player = {
        id: [3, 7, 11, 23, 30, 5, 9, 14, 21, 33][i],
        team,
        x: s[0] + (team ? 0 : 0),
        y: s[1] + (team ? 2.5 : 0),
        tx: s[0],
        ty: s[1],
        speed: rand(6, 9),
        trail: [],
        mark: team ? i - 5 : undefined,
        seed: Math.random() * 10,
      }
      this.players.push(p)
    }
  }

  resize(w: number, h: number) {
    this.W = w
    this.H = h
    // Frame the court from Y_NEAR to the baseline: sidelines slightly wider than the view at the bottom.
    const aspect = w / h
    const near = aspect > 1.1 ? 1.0 : 1.38 // square/phone frames crop the corners to keep players big
    const zn = D + Y_NEAR
    const zf = D + 47
    this.kx = (near * w * zn) / 50
    const top = aspect > 1.1 ? 0.33 : 0.36
    const bottom = 1.02
    this.ky = ((bottom - top) * h) / (1 / zn - 1 / zf)
    this.hy = bottom * h - this.ky / zn
  }

  project(x: number, y: number, h = 0) {
    const z = y + D
    return { x: this.W / 2 + ((x - 25) * this.kx) / z, y: this.hy + this.ky / z - (h * this.kx * 0.82) / z, s: this.kx / z }
  }

  private unproject(sx: number, sy: number) {
    const dy = Math.max(sy - this.hy, 1)
    const z = this.ky / dy
    return { x: 25 + ((sx - this.W / 2) * z) / this.kx, y: z - D }
  }

  private handPos(p: Player, t: number): Vec3 {
    const dribble = 1 + Math.abs(Math.sin(t * 7 + p.seed)) * 2
    return { x: p.x + 0.9, y: p.y - 0.3, h: dribble }
  }

  // ---- update ------------------------------------------------------------------------------------
  update(dt: number) {
    this.time += dt
    const t = this.time
    const offense = this.players.filter((p) => p.team === 0)
    const move = this.calm ? 0 : 1

    // players
    for (const [i, p] of this.players.entries()) {
      if (p.team === 0) {
        if (Math.hypot(p.tx - p.x, p.ty - p.y) < 1 || Math.random() < dt * 0.15) {
          const ang = rand(-1.35, 1.35)
          const r = i === this.holder ? rand(16, 25) : rand(7, 25)
          p.tx = clamp(HOOP.x + Math.sin(ang) * r * 1.05, 3, 47)
          p.ty = clamp(HOOP.y - Math.cos(ang) * r, 15, 45)
        }
      } else {
        const m = this.players[p.mark!]
        // stay between your man and the hoop
        p.tx = lerp(m.x, HOOP.x, 0.22)
        p.ty = lerp(m.y, HOOP.y, 0.22)
      }
      const dx = p.tx - p.x
      const dy = p.ty - p.y
      const dist = Math.hypot(dx, dy)
      if (dist > 0.05) {
        const step = Math.min(dist, p.speed * dt * move * (p.team ? 1.1 : 1))
        p.x += (dx / dist) * step
        p.y += (dy / dist) * step
      }
      if (!p.trail.length || Math.hypot(p.trail[p.trail.length - 1].x - p.x, p.trail[p.trail.length - 1].y - p.y) > 0.7) {
        p.trail.push({ x: p.x, y: p.y })
        if (p.trail.length > 18) p.trail.shift()
      }
    }

    // ball
    if (this.grabbed && this.pointer) {
      // the ball follows the pointer in screen space; store a matching 3D point for drawing
      this.ballScreen = { x: this.pointer.x, y: this.pointer.y }
      this.grabSamples.push({ x: this.pointer.x, y: this.pointer.y, t })
      while (this.grabSamples.length && t - this.grabSamples[0].t > 0.12) this.grabSamples.shift()
    } else if (this.flight) {
      const f = this.flight
      f.t += dt
      const k = clamp(f.t / f.dur, 0, 1)
      const to = typeof f.to === 'number' ? this.handPos(this.players[f.to], t) : f.to
      this.ball = {
        x: lerp(f.from.x, to.x, k),
        y: lerp(f.from.y, to.y, k),
        h: lerp(f.from.h, to.h, k) + Math.sin(Math.PI * k) * f.arc,
      }
      if (k >= 1) this.land(f)
    } else {
      this.ball = this.handPos(this.players[this.holder], t)
      if (!this.calm && t > this.nextAction && t - this.lastUser > 3) this.act(offense)
    }

    if (!this.grabbed) {
      const s = this.project(this.ball.x, this.ball.y, this.ball.h)
      this.ballScreen = { x: s.x, y: s.y }
    }
    this.ballTrail.push({ ...this.ballScreen })
    if (this.ballTrail.length > 14) this.ballTrail.shift()

    this.popups = this.popups.filter((p) => t - p.t < 1.4)
    this.handlePointer()
  }

  private act(offense: Player[]) {
    const holder = this.players[this.holder]
    const dHoop = Math.hypot(holder.x - HOOP.x, holder.y - HOOP.y)
    if (Math.random() < 0.3 && dHoop < 26) {
      this.shoot(this.handPos(holder, this.time), Math.random() < 0.55, dHoop > ARC_R ? 3 : 2, false)
    } else {
      const others = offense.filter((p) => this.players.indexOf(p) !== this.holder)
      const to = this.players.indexOf(others[Math.floor(Math.random() * others.length)])
      this.flight = { from: { ...this.ball }, to, t: 0, dur: 0.45, arc: 1.2, kind: 'pass' }
    }
  }

  private shoot(from: Vec3, made: boolean, pts: number, byUser: boolean) {
    const miss = made ? 0 : (Math.random() < 0.5 ? -1 : 1) * rand(0.9, 1.6)
    const dist = Math.hypot(from.x - HOOP.x, from.y - HOOP.y)
    this.flight = {
      from,
      to: { x: HOOP.x + miss, y: HOOP.y - (made ? 0 : 0.4), h: HOOP.h + 0.3 },
      t: 0,
      dur: clamp(0.65 + dist * 0.025, 0.7, 1.25),
      arc: clamp(4 + dist * 0.18, 4, 9),
      kind: 'shot',
      made,
      pts,
      byUser,
    }
  }

  private land(f: Flight) {
    const t = this.time
    if (f.kind === 'pass' && typeof f.to === 'number') {
      this.holder = f.to
      this.flight = null
      this.nextAction = t + rand(1.4, 2.6)
    } else if (f.kind === 'shot') {
      this.stats.shots += 1
      if (f.byUser) this.stats.youShots += 1
      const at = this.project(HOOP.x, HOOP.y, HOOP.h + 2)
      if (f.made) {
        this.stats.points += f.pts ?? 2
        if (f.byUser) this.stats.youMade += 1
        this.popups.push({ text: `+${f.pts}`, x: at.x, y: at.y, t, good: true })
        this.flight = { from: { ...this.ball }, to: { x: HOOP.x, y: HOOP.y, h: 0 }, t: 0, dur: 0.45, arc: 0, kind: 'drop' }
      } else {
        this.popups.push({ text: 'miss', x: at.x, y: at.y, t, good: false })
        const lx = clamp(HOOP.x + rand(-11, 11), 4, 46)
        const ly = clamp(HOOP.y - rand(4, 12), 16, 44)
        this.flight = { from: { ...this.ball }, to: { x: lx, y: ly, h: 0 }, t: 0, dur: 0.7, arc: 3, kind: 'loose' }
      }
      this.onStats?.({ ...this.stats })
    } else {
      // drop or loose ball: the nearest offensive player goes and gets it
      const off = this.players.filter((p) => p.team === 0)
      let best = off[0]
      for (const p of off) if (Math.hypot(p.x - this.ball.x, p.y - this.ball.y) < Math.hypot(best.x - this.ball.x, best.y - this.ball.y)) best = p
      const i = this.players.indexOf(best)
      this.flight = { from: { ...this.ball }, to: i, t: 0, dur: 0.5, arc: 1.5, kind: 'pass' }
    }
  }

  // ---- pointer: grab the ball, flick it at the rim -----------------------------------------------
  private wasDown = false
  private handlePointer() {
    const p = this.pointer
    const down = !!p?.down
    if (p && down && !this.wasDown && !this.grabbed) {
      // A pinch or a mouse press anywhere calls the ball over; a touch has to start near it, so
      // swiping across the court still scrolls the page on phones.
      if (p.source !== 'touch' || this.nearBall(p.x, p.y)) {
        this.grabbed = true
        this.flight = null
        this.grabSamples = []
        this.lastUser = this.time
      }
    }
    if (this.grabbed && (!p || (!down && this.wasDown))) this.release()
    this.wasDown = down
  }

  nearBall(x: number, y: number) {
    return Math.hypot(x - this.ballScreen.x, y - this.ballScreen.y) < Math.max(56, this.W * 0.1)
  }

  /** Let go without throwing (e.g. the browser took over the touch for scrolling). */
  cancel() {
    if (this.grabbed) {
      this.grabSamples = []
      this.release()
    }
    this.pointer = null
    this.wasDown = false
  }

  isGrabbed() {
    return this.grabbed
  }

  private release() {
    const byHand = this.pointer?.source === 'hand'
    this.grabbed = false
    this.lastUser = this.time
    const s = this.grabSamples
    const pos = { ...this.ballScreen }
    let vx = 0
    let vy = 0
    if (s.length >= 2) {
      const a = s[0]
      const b = s[s.length - 1]
      const dt = Math.max(b.t - a.t, 1 / 120)
      vx = (b.x - a.x) / dt
      vy = (b.y - a.y) / dt
    }
    // Where on the floor is the ball? Clamp inside the court so a release up in the sky still works.
    const g = this.unproject(pos.x, Math.max(pos.y, this.hy + this.ky / (D + 44)))
    const gx = clamp(g.x, 1, 49)
    const gy = clamp(g.y, Y_NEAR + 2, 43)
    const z = gy + D
    const floorY = this.hy + this.ky / z
    const h = clamp((floorY - pos.y) / ((this.kx * 0.82) / z), 0, 14)
    const from = { x: gx, y: gy, h }
    const speed = Math.hypot(vx, vy)
    // hands are less precise than a mouse, so they get a gentler threshold and a wider aim window
    const need = byHand ? 0.35 : 0.55
    const flickUp = vy < -this.H * need && speed > this.H * (need + 0.05)
    if (flickUp) {
      const rim = this.project(HOOP.x, HOOP.y, HOOP.h)
      const want = Math.atan2(rim.y - pos.y, rim.x - pos.x)
      const got = Math.atan2(vy, vx)
      let err = Math.abs(want - got)
      if (err > Math.PI) err = 2 * Math.PI - err
      const dist = Math.hypot(gx - HOOP.x, gy - HOOP.y)
      const made = err < (byHand ? 0.5 : 0.32) && Math.random() < (dist > ARC_R ? 0.75 : 0.9)
      this.shoot(from, made, dist > ARC_R ? 3 : 2, true)
    } else {
      this.flight = { from, to: { x: gx, y: gy, h: 0 }, t: 0, dur: 0.35, arc: 0, kind: 'loose' }
    }
  }

  // ---- draw --------------------------------------------------------------------------------------
  draw(ctx: CanvasRenderingContext2D, colors: { line: string; accent: string; teamA: string; teamB: string; text: string }) {
    const { W, H } = this
    ctx.clearRect(0, 0, W, H)
    this.drawCourt(ctx, colors.line)

    type Item = { y: number; draw: () => void }
    const items: Item[] = []
    for (const p of this.players) items.push({ y: p.y, draw: () => this.drawPlayer(ctx, p, colors) })
    items.push({ y: HOOP.y + 1.3, draw: () => this.drawHoop(ctx, colors) })
    items.push({ y: this.grabbed ? -100 : this.ball.y - 0.2, draw: () => this.drawBall(ctx, colors) })
    // the ball is drawn last when it's in the air near the rim or held by the visitor
    items.sort((a, b) => b.y - a.y)
    if (this.flight?.kind === 'shot' || this.grabbed) {
      const bi = items.findIndex((i) => i.y === (this.grabbed ? -100 : this.ball.y - 0.2))
      items.push(items.splice(bi, 1)[0])
    }
    for (const i of items) i.draw()

    for (const p of this.popups) {
      const k = (this.time - p.t) / 1.4
      ctx.globalAlpha = 1 - k * k
      ctx.fillStyle = p.good ? colors.accent : colors.text
      ctx.font = `600 ${Math.round(clamp(W * 0.045, 18, 34))}px "Bricolage Grotesque Variable", system-ui`
      ctx.textAlign = 'center'
      ctx.fillText(p.text, p.x, p.y - 28 - k * 34)
      ctx.globalAlpha = 1
    }

    if (this.pointer?.source === 'hand') {
      const { x, y, down } = this.pointer
      ctx.strokeStyle = colors.accent
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, down ? 10 : 16, 0, Math.PI * 2)
      ctx.stroke()
      if (down) {
        ctx.fillStyle = colors.accent
        ctx.beginPath()
        ctx.arc(x, y, 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  private path(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
    ctx.beginPath()
    pts.forEach(([x, y], i) => {
      const s = this.project(x, y)
      if (i) ctx.lineTo(s.x, s.y)
      else ctx.moveTo(s.x, s.y)
    })
    ctx.stroke()
  }

  private arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 40): [number, number][] {
    const out: [number, number][] = []
    for (let i = 0; i <= n; i++) {
      const a = lerp(a0, a1, i / n)
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
    return out
  }

  private drawCourt(ctx: CanvasRenderingContext2D, line: string) {
    ctx.strokeStyle = line
    ctx.lineWidth = 1.25
    // faint floor grid (the "court mapped" look)
    ctx.save()
    ctx.globalAlpha = 0.35
    ctx.lineWidth = 0.6
    for (let x = 5; x < 50; x += 5) this.path(ctx, [[x, 0], [x, 47]])
    for (let y = 5; y < 47; y += 5) this.path(ctx, [[0, y], [50, y]])
    ctx.restore()
    this.path(ctx, [[0, 0], [50, 0], [50, 47], [0, 47], [0, 0]])
    this.path(ctx, this.arc(25, 0, 6, 0, Math.PI))
    this.path(ctx, [[17, 47], [17, 28], [33, 28], [33, 47]])
    this.path(ctx, this.arc(25, 28, 6, Math.PI, 2 * Math.PI))
    ctx.save()
    ctx.setLineDash([4, 5])
    this.path(ctx, this.arc(25, 28, 6, 0, Math.PI))
    ctx.restore()
    // three-point line: corners, then the arc around the hoop
    const a = Math.asin((25 - 3) / ARC_R)
    const cornerY = HOOP.y - Math.cos(a) * ARC_R
    this.path(ctx, [[3, 47], [3, cornerY]])
    this.path(ctx, [[47, 47], [47, cornerY]])
    this.path(ctx, this.arc(HOOP.x, HOOP.y, ARC_R, -Math.PI / 2 - a, -Math.PI / 2 + a, 60))
    this.path(ctx, this.arc(HOOP.x, HOOP.y, 4, Math.PI, 2 * Math.PI, 20))
    // keypoint markers, like the court model's 24 keypoints
    ctx.fillStyle = line
    const kps: [number, number][] = [
      [0, 0], [50, 0], [0, 47], [50, 47], [17, 47], [33, 47], [17, 28], [33, 28], [3, 47], [47, 47], [3, cornerY], [47, cornerY], [25, 0], [25, 28],
    ]
    for (const [x, y] of kps) {
      const s = this.project(x, y)
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4)
    }
  }

  private brackets(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, label?: string) {
    const c = Math.max(4, Math.min(w, h) * 0.28)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(x, y + c); ctx.lineTo(x, y); ctx.lineTo(x + c, y)
    ctx.moveTo(x + w - c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + c)
    ctx.moveTo(x + w, y + h - c); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - c, y + h)
    ctx.moveTo(x + c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - c)
    ctx.stroke()
    if (label) {
      const fs = Math.round(clamp(this.W * 0.016, 9, 12))
      ctx.font = `500 ${fs}px "JetBrains Mono Variable", ui-monospace, monospace`
      const tw = ctx.measureText(label).width
      ctx.fillStyle = color
      ctx.fillRect(x, y - fs - 6, tw + 8, fs + 5)
      ctx.fillStyle = '#0a0b0d'
      ctx.textAlign = 'left'
      ctx.fillText(label, x + 4, y - 5)
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: Player, colors: { teamA: string; teamB: string }) {
    const color = p.team ? colors.teamB : colors.teamA
    // trail (tracking history)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5
    for (let i = 1; i < p.trail.length; i++) {
      const a = this.project(p.trail[i - 1].x, p.trail[i - 1].y)
      const b = this.project(p.trail[i].x, p.trail[i].y)
      ctx.globalAlpha = (i / p.trail.length) * 0.5
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    }
    ctx.globalAlpha = 1
    const foot = this.project(p.x, p.y)
    const head = this.project(p.x, p.y, 6.5)
    const h = foot.y - head.y
    const w = h * 0.4
    // shadow + simple body silhouette
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.beginPath(); ctx.ellipse(foot.x, foot.y, w * 0.55, w * 0.16, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = color
    ctx.globalAlpha = 0.22
    const bw = w * 0.5
    ctx.beginPath()
    ctx.roundRect(foot.x - bw / 2, head.y + h * 0.2, bw, h * 0.8, bw * 0.45)
    ctx.fill()
    ctx.beginPath(); ctx.arc(foot.x, head.y + h * 0.1, h * 0.085, 0, Math.PI * 2); ctx.fill()
    ctx.globalAlpha = 1
    const tag = String(p.id).padStart(2, '0')
    this.brackets(ctx, foot.x - w / 2, head.y - h * 0.04, w, h * 1.06, color, this.W < 520 ? tag : `ID ${tag}`)
    ctx.fillStyle = color
    ctx.beginPath(); ctx.arc(foot.x, foot.y, 2.2, 0, Math.PI * 2); ctx.fill()
  }

  private drawHoop(ctx: CanvasRenderingContext2D, colors: { line: string; accent: string; text: string }) {
    const bl = this.project(22, 43, 9.6)
    const tr = this.project(28, 43, 13.2)
    ctx.strokeStyle = colors.text
    ctx.globalAlpha = 0.7
    ctx.lineWidth = 1.5
    ctx.strokeRect(bl.x, tr.y, tr.x - bl.x, bl.y - tr.y)
    const pole = this.project(25, 46, 0)
    const poleTop = this.project(25, 46, 10)
    ctx.beginPath(); ctx.moveTo(pole.x, pole.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke()
    ctx.globalAlpha = 1
    const rim = this.project(HOOP.x, HOOP.y, HOOP.h)
    const rx = 0.75 * rim.s
    ctx.strokeStyle = colors.accent
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.ellipse(rim.x, rim.y, rx, rx * 0.32, 0, 0, Math.PI * 2); ctx.stroke()
    // net
    ctx.globalAlpha = 0.5
    ctx.lineWidth = 1
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(rim.x + (i / 2) * rx, rim.y); ctx.lineTo(rim.x + (i / 2) * rx * 0.55, rim.y + rx * 1.1); ctx.stroke()
    }
    ctx.globalAlpha = 1
    this.brackets(ctx, rim.x - rx * 1.5, rim.y - rx * 0.9, rx * 3, rx * 2.4, colors.accent, 'rim')
  }

  private drawBall(ctx: CanvasRenderingContext2D, colors: { accent: string }) {
    const { x, y } = this.ballScreen
    const depth = this.grabbed ? this.project(25, 24).s : this.project(this.ball.x, this.ball.y).s
    const r = Math.max(3.5, 0.62 * depth * (this.grabbed ? 1.25 : 1))
    // motion trail
    for (let i = 1; i < this.ballTrail.length; i++) {
      const a = this.ballTrail[i - 1]
      const b = this.ballTrail[i]
      ctx.strokeStyle = colors.accent
      ctx.globalAlpha = (i / this.ballTrail.length) * 0.45
      ctx.lineWidth = r * (i / this.ballTrail.length)
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    }
    ctx.globalAlpha = 1
    if (!this.grabbed) {
      const f = this.project(this.ball.x, this.ball.y)
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.35, 0, 0, Math.PI * 2); ctx.fill()
    }
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
    g.addColorStop(0, '#ffb07a')
    g.addColorStop(1, colors.accent)
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(20,10,5,0.55)'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.stroke()
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.45, r, 0, 0, Math.PI * 2); ctx.stroke()
    const b = r * 2.6
    this.brackets(ctx, x - b / 2, y - b / 2, b, b, colors.accent, 'ball')
  }
}
