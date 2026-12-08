import { useEffect, useRef, useState } from 'react'
import { CourtSim, type SimStats } from './sim'
import { HAND_CONNECTIONS, HandTracker, type HandFrame } from './handTracker'

type HandState = 'off' | 'starting' | 'on' | 'error'

const COLORS = {
  line: 'rgba(214, 222, 235, 0.42)',
  accent: '#ff7a3d',
  teamA: '#c6f36b',
  teamB: '#7cc4ff',
  text: '#e9edf3',
}

export function CourtStage() {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const camCanvas = useRef<HTMLCanvasElement>(null)
  const simRef = useRef<CourtSim | null>(null)
  const tracker = useRef<HandTracker | null>(null)
  const [stats, setStats] = useState<SimStats>({ shots: 0, points: 0, youMade: 0, youShots: 0 })
  const [hand, setHand] = useState<HandState>('off')
  const [handSeen, setHandSeen] = useState(false)
  const [error, setError] = useState('')
  const [grabbing, setGrabbing] = useState(false)

  // simulation + render loop
  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const sim = new CourtSim(calm)
    simRef.current = sim
    sim.onStats = setStats

    const fit = () => {
      const r = el.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      el.width = Math.round(r.width * dpr)
      el.height = Math.round(r.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sim.resize(r.width, r.height)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)

    let visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0 })
    io.observe(el)

    let raf = 0
    let last = performance.now()
    // a short head start so the first frame already has players in motion with trails
    for (let i = 0; i < 90; i++) sim.update(1 / 60)
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min((now - last) / 1000, 1 / 20)
      last = now
      if (!visible || document.hidden) return
      sim.update(dt)
      sim.draw(ctx, COLORS)
      setGrabbing((g) => (g === sim.isGrabbed() ? g : sim.isGrabbed()))
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
    }
  }, [])

  // mouse + touch
  useEffect(() => {
    const el = canvas.current!
    const local = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const onDown = (e: PointerEvent) => {
      if (tracker.current) return // the hand is in charge
      const sim = simRef.current!
      const p = local(e)
      const source = e.pointerType === 'mouse' || e.pointerType === 'pen' ? 'mouse' : 'touch'
      sim.pointer = { ...p, down: true, source }
      if (sim.isGrabbed() || source === 'mouse' || sim.nearBall(p.x, p.y)) el.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      const sim = simRef.current!
      if (tracker.current || !sim.pointer) return
      sim.pointer = { ...sim.pointer, ...local(e) }
    }
    const onUp = (e: PointerEvent) => {
      const sim = simRef.current!
      if (tracker.current || !sim.pointer) return
      sim.pointer = { ...sim.pointer, ...local(e), down: false }
    }
    const onCancel = () => !tracker.current && simRef.current?.cancel()
    // Block page scrolling only for touches that start on the ball.
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0]
      if (t && !tracker.current && simRef.current?.nearBall(local(t).x, local(t).y)) e.preventDefault()
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onCancel)
    el.addEventListener('touchstart', onTouchStart, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('touchstart', onTouchStart)
    }
  }, [])

  useEffect(() => () => tracker.current?.stop(), [])

  const drawCam = (f: HandFrame, video: HTMLVideoElement) => {
    const c = camCanvas.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const w = c.width
    const h = c.height
    ctx.save()
    ctx.translate(w, 0)
    ctx.scale(-1, 1) // mirror, like a selfie camera
    ctx.drawImage(video, 0, 0, w, h)
    ctx.fillStyle = 'rgba(10,11,13,0.35)'
    ctx.fillRect(0, 0, w, h)
    if (f.landmarks) {
      const lm = f.landmarks
      ctx.strokeStyle = f.pinch ? COLORS.accent : COLORS.teamA
      ctx.lineWidth = 2
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath()
        ctx.moveTo(lm[a].x * w, lm[a].y * h)
        ctx.lineTo(lm[b].x * w, lm[b].y * h)
        ctx.stroke()
      }
      ctx.fillStyle = '#fff'
      for (const p of lm) {
        ctx.beginPath()
        ctx.arc(p.x * w, p.y * h, 2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }

  const toggleHand = async () => {
    if (tracker.current) {
      tracker.current.stop()
      tracker.current = null
      simRef.current?.cancel()
      setHand('off')
      setHandSeen(false)
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setHand('error')
      setError('This browser has no camera access.')
      return
    }
    setHand('starting')
    setError('')
    const t = new HandTracker((f) => {
      const sim = simRef.current
      if (!sim || tracker.current !== t) return
      drawCam(f, t.video)
      setHandSeen((s) => (s === f.present ? s : f.present))
      if (!f.present) {
        if (sim.pointer) sim.pointer = { ...sim.pointer, down: false }
        return
      }
      sim.pointer = { x: f.x * sim.W, y: f.y * sim.H, down: f.pinch, source: 'hand' }
    })
    tracker.current = t
    try {
      await t.start()
      if (tracker.current === t) setHand('on')
    } catch (e) {
      t.stop()
      tracker.current = null
      setHand('error')
      const name = (e as Error)?.name
      setError(
        name === 'NotAllowedError'
          ? 'Camera permission was blocked. You can still play with your mouse or finger.'
          : name === 'NotFoundError'
            ? 'No camera found. You can still play with your mouse or finger.'
            : 'Hand tracking could not start here. You can still play with your mouse or finger.',
      )
    }
  }

  const youLine = stats.youShots ? `${stats.youMade}/${stats.youShots}` : '—'

  return (
    <div className="stage" ref={wrap}>
      <div className="stage-frame">
        <canvas
          ref={canvas}
          className={`stage-canvas ${grabbing ? 'is-grabbing' : ''}`}
          aria-label="Interactive basketball court drawn like a computer-vision overlay. Grab the ball and flick it at the rim."
          role="img"
        />
        <div className="hud hud-tl">
          <span className="live-dot" aria-hidden /> live
          <span className="hud-sep">/</span>
          <span className="hud-dim">players · ball · rim · court</span>
        </div>
        <div className="hud hud-tr" aria-live="polite">
          <span>
            <span className="hud-dim">pts</span> {stats.points}
          </span>
          <span>
            <span className="hud-dim">you</span> {youLine}
          </span>
        </div>
        <span className="corner c1" />
        <span className="corner c2" />
        <span className="corner c3" />
        <span className="corner c4" />
        {hand !== 'off' && hand !== 'error' && (
          <div className="cam">
            <canvas ref={camCanvas} width={192} height={144} />
            <div className="cam-label">
              {hand === 'starting' ? 'loading hand model…' : handSeen ? 'pinch to grab · let go to shoot' : 'show your hand'}
            </div>
          </div>
        )}
      </div>
      <div className="stage-bar">
        <p className="stage-hint">
          {hand === 'on'
            ? 'Pinch to grab the ball, flick up toward the rim, and let go.'
            : 'Grab the ball and flick it at the rim.'}
        </p>
        <button className={`hand-btn ${hand === 'on' ? 'is-on' : ''}`} onClick={toggleHand} disabled={hand === 'starting'}>
          <HandIcon />
          {hand === 'on' ? 'Stop camera' : hand === 'starting' ? 'Starting…' : 'Play with your hand'}
        </button>
      </div>
      {hand === 'error' && <p className="stage-error">{error}</p>}
      {hand !== 'on' && hand !== 'error' && (
        <p className="stage-note">Hand tracking runs in your browser; no video leaves your device.</p>
      )}
    </div>
  )
}

function HandIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M18 11V6a2 2 0 0 0-4 0v5" />
      <path d="M14 10V4a2 2 0 0 0-4 0v6" />
      <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
    </svg>
  )
}
