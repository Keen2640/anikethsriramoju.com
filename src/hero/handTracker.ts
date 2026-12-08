// Webcam hand tracking for the hero court, all on the visitor's device: MediaPipe's hand landmarker
// runs in the browser, and no video frame ever leaves the page.
import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision'

const VERSION = '1.3.0' // keep in step with @mediapipe/tasks-vision in package.json
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export type HandFrame = {
  present: boolean
  /** Pinch point (between thumb and index tips), 0..1 in the mirrored camera view. */
  x: number
  y: number
  pinch: boolean
  landmarks: NormalizedLandmark[] | null
}

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

export class HandTracker {
  private landmarker: HandLandmarker | null = null
  private stream: MediaStream | null = null
  private raf = 0
  private lastTs = -1
  private pinching = false
  private sx = 0.5
  private sy = 0.5
  readonly video: HTMLVideoElement
  private onFrame: (f: HandFrame) => void

  constructor(onFrame: (f: HandFrame) => void) {
    this.onFrame = onFrame
    this.video = document.createElement('video')
    this.video.playsInline = true
    this.video.muted = true
  }

  async start() {
    // Ask for the camera first so the permission prompt shows up right away, then load the model.
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    })
    this.video.srcObject = this.stream
    await this.video.play()
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    const fileset = await FilesetResolver.forVisionTasks(WASM)
    const make = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
      })
    this.landmarker = await make('GPU').catch(() => make('CPU'))
    if (!this.stream) {
      // stopped while loading
      this.landmarker.close()
      this.landmarker = null
      return
    }
    this.loop()
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    const v = this.video
    if (!this.landmarker || v.readyState < 2) return
    const ts = performance.now()
    if (v.currentTime === this.lastTs) return
    this.lastTs = v.currentTime
    const res = this.landmarker.detectForVideo(v, ts)
    const lm = res.landmarks?.[0]
    if (!lm) {
      this.pinching = false
      this.onFrame({ present: false, x: this.sx, y: this.sy, pinch: false, landmarks: null })
      return
    }
    const d = (a: NormalizedLandmark, b: NormalizedLandmark) => Math.hypot(a.x - b.x, a.y - b.y)
    const size = d(lm[0], lm[9]) || 1e-3 // wrist to middle knuckle: scale for any distance from the camera
    const gap = d(lm[4], lm[8]) / size
    // Hysteresis so a pinch held near the threshold doesn't flicker.
    if (this.pinching ? gap > 0.55 : gap < 0.32) this.pinching = !this.pinching
    // Mirror x (selfie view) and use the central part of the frame so arms don't have to stretch.
    const rx = 1 - (lm[4].x + lm[8].x) / 2
    const ry = (lm[4].y + lm[8].y) / 2
    const nx = Math.min(1, Math.max(0, (rx - 0.15) / 0.7))
    const ny = Math.min(1, Math.max(0, (ry - 0.12) / 0.66))
    this.sx += (nx - this.sx) * 0.55
    this.sy += (ny - this.sy) * 0.55
    this.onFrame({ present: true, x: this.sx, y: this.sy, pinch: this.pinching, landmarks: lm })
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.video.srcObject = null
    this.landmarker?.close()
    this.landmarker = null
  }
}
