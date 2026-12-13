import { createRunnerGame } from '../../src/lib/dakar-game'
import type { Direction, GameState, RunnerGame } from '../../src/lib/dakar-game'

type Phase = 'ready' | 'loading' | 'running' | 'paused' | 'over' | 'unavailable'
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const format = new Intl.NumberFormat('fr-SN')
const host = $('host')
const panels = { ready: $('menu'), paused: $('pause'), over: $('over'), unavailable: $('nogl'), loading: $('loading') } as Record<string, HTMLElement>

let phase: Phase = 'ready'
let engine: RunnerGame | null = null
let request = 0
let best = 0
let audio: AudioContext | null = null
let muted = false
try { best = Number(localStorage.getItem('dakar-best')) || 0 } catch { /* stockage indisponible */ }

function show(next: Phase) {
  phase = next
  for (const [name, panel] of Object.entries(panels)) panel.hidden = name !== next
  $('hud').hidden = !(next === 'running' || next === 'paused')
  $('best').textContent = format.format(best)
}

function hud(stats: GameState) {
  $('score').textContent = format.format(stats.score)
  $('coins').textContent = String(stats.coins)
  $('distance').textContent = `${format.format(Math.floor(stats.distance))} m`
}

function sound(event: 'start' | 'coin' | 'jump' | 'crash') {
  if (muted || !audio || audio.state !== 'running') return
  const context = audio
  const notes = { start: [330, 440, 587], coin: [740, 1109], jump: [200, 325], crash: [115, 75] }[event]
  notes.forEach((pitch, index) => {
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    const now = context.currentTime + index * 0.055
    oscillator.type = event === 'crash' ? 'triangle' : 'sine'
    oscillator.frequency.setValueAtTime(pitch, now)
    envelope.gain.setValueAtTime(0.001, now)
    envelope.gain.exponentialRampToValueAtTime(0.07, now + 0.012)
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    oscillator.connect(envelope).connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + 0.17)
  })
}

async function start() {
  if (phase === 'loading' || phase === 'running') return
  const mine = ++request
  show('loading')
  hud({ score: 0, distance: 0, coins: 0, speed: 0 })
  try {
    if (!audio && typeof AudioContext === 'function') audio = new AudioContext()
    void audio?.resume().catch(() => {})
    if (!engine) {
      engine = createRunnerGame(host as HTMLDivElement, {
        onStats: hud,
        onSound: sound,
        onCrash: (result) => {
          hud(result)
          if (result.score > best) {
            best = result.score
            try { localStorage.setItem('dakar-best', String(best)) } catch { /* ignoré */ }
          }
          $('final').textContent = format.format(result.score)
          $('final-coins').textContent = String(result.coins)
          $('final-distance').textContent = `${format.format(Math.floor(result.distance))} m`
          show('over')
        },
        onUnavailable: () => { engine?.destroy(); engine = null; show('unavailable') },
      })
    }
    // Laisse un court instant au personnage 3D pour se charger.
    await Promise.race([engine.ready, new Promise((resolve) => setTimeout(resolve, 4000))])
    if (mine !== request || !engine) return
    engine.start()
    show('running')
  } catch {
    show('unavailable')
  }
}

function pause() {
  if (phase !== 'running') return
  engine?.pause()
  show('paused')
}
function resume() {
  if (phase !== 'paused') return
  engine?.resume()
  show('running')
}
function menu() {
  if (phase !== 'paused') return
  ++request
  engine?.pause()
  show('ready')
}
function input(direction: Direction) {
  if (phase === 'running') engine?.input(direction)
}

// Gestes : glisser dans une direction ; un simple toucher fait sauter.
let touch: { id: number; x: number; y: number } | null = null
const stage = $('stage')
stage.addEventListener('pointerdown', (event) => {
  if (phase !== 'running' || (event.target as HTMLElement).closest('button')) return
  touch = { id: event.pointerId, x: event.clientX, y: event.clientY }
})
stage.addEventListener('pointermove', (event) => {
  if (!touch || event.pointerId !== touch.id) return
  const dx = event.clientX - touch.x
  const dy = event.clientY - touch.y
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return
  input(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  touch = null
})
const endTouch = (event: PointerEvent) => {
  if (touch && event.pointerId === touch.id && event.type === 'pointerup') input('up')
  touch = null
}
stage.addEventListener('pointerup', endTouch)
stage.addEventListener('pointercancel', endTouch)

window.addEventListener('keydown', (event) => {
  const map: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
  if (map[event.key]) { event.preventDefault(); input(map[event.key]) }
  else if (event.code === 'Space' && (phase === 'ready' || phase === 'over')) void start()
  else if (event.code === 'KeyP' || event.code === 'Escape') { if (phase === 'running') pause(); else resume() }
})
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
;(window as unknown as { dakarPause: () => void }).dakarPause = pause

$('play').addEventListener('click', () => void start())
$('again').addEventListener('click', () => void start())
$('pause-btn').addEventListener('click', pause)
$('resume').addEventListener('click', resume)
$('to-menu').addEventListener('click', menu)
$('sound').addEventListener('click', () => {
  muted = !muted
  $('sound').textContent = muted ? '🔇' : '🔊'
  void audio?.resume().catch(() => {})
})
show('ready')
