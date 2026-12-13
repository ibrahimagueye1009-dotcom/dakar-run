import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, CircleHelp, Coins,
  Gauge, Keyboard, MapPin, Maximize, Minimize, Pause, Play, RotateCcw,
  Smartphone, Trophy, Volume2, VolumeX,
} from 'lucide-react'
import type { Direction, GameState, RunnerGame } from '@/lib/dakar-game'
import './dakar-run.css'

type Phase = 'ready' | 'loading' | 'running' | 'paused' | 'over' | 'unavailable'
type Sound = 'start' | 'coin' | 'jump' | 'crash'

const emptyStats: GameState = { score: 0, distance: 0, coins: 0, speed: 0 }
const numberFormat = new Intl.NumberFormat('fr-SN')
const coverPath = '/img/dakar-cover.jpg'
const coverUrl = (width: number) => `/.netlify/images?url=${coverPath}&w=${width}&fm=webp`
const directions: Record<string, Direction> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
}

function Emblem() {
  return <svg viewBox="0 0 28 25" fill="currentColor" aria-hidden="true">
    <path d="M8 2h11l7 9-8 12H2l4-6h9l4-6-3-4H5z" />
    <path d="M3 10h11l-3 4H0z" opacity=".65" />
  </svg>
}

function Flag({ className = '' }: { className?: string }) {
  return <span className={`sn-flag ${className}`} aria-label="Sénégal" role="img">
    <svg viewBox="0 0 30 20" aria-hidden="true">
      <path fill="#13854e" d="M0 0h10v20H0z" />
      <path fill="#ffdf55" d="M10 0h10v20H10z" />
      <path fill="#dc4b48" d="M20 0h10v20H20z" />
      <path fill="#13854e" d="m15 6.4 1 2.3 2.6.2-1.9 1.7.6 2.5-2.3-1.3-2.2 1.3.6-2.5-1.9-1.7 2.5-.2z" />
    </svg>
  </span>
}

export function DakarRun() {
  const [phase, setPhase] = useState<Phase>('ready')
  const [stats, setStats] = useState<GameState>(emptyStats)
  const [best, setBest] = useState(0)
  const [sound, setSound] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const stage = useRef<HTMLElement>(null)
  const canvasHost = useRef<HTMLDivElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  const engine = useRef<RunnerGame | null>(null)
  const current = useRef<Phase>('ready')
  const audio = useRef<AudioContext | null>(null)
  const audible = useRef(false)
  const runRequest = useRef(0)
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null)

  const moveTo = useCallback((next: Phase) => {
    current.current = next
    setPhase(next)
  }, [])

  const playSound = useCallback((event: Sound) => {
    const context = audio.current
    if (!audible.current || !context || context.state !== 'running') return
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
  }, [])

  const toggleSound = () => {
    if (!audible.current && !audio.current && typeof AudioContext === 'function') {
      try { audio.current = new AudioContext() } catch { return }
    }
    if (!audio.current) return
    audible.current = !audible.current
    setSound(audible.current)
    if (audible.current) void audio.current.resume().then(() => playSound('coin')).catch(() => {})
  }

  const start = useCallback(async () => {
    if (current.current === 'loading' || current.current === 'running') return
    const request = ++runRequest.current
    moveTo('loading')
    setStats(emptyStats)
    setAnnouncement('Préparation de la piste.')
    try {
      if (!engine.current) {
        const { createRunnerGame } = await import('@/lib/dakar-game')
        if (request !== runRequest.current || !canvasHost.current) return
        engine.current = createRunnerGame(canvasHost.current, {
          onStats: setStats,
          onSound: playSound,
          onCrash: (result) => {
            setStats(result)
            setBest((record) => Math.max(record, result.score))
            setAnnouncement(`Fin de course. ${numberFormat.format(result.score)} points.`)
            moveTo('over')
          },
          onUnavailable: () => {
            engine.current?.destroy()
            engine.current = null
            setAnnouncement('La 3D est indisponible.')
            moveTo('unavailable')
          },
        })
      }
      // Laisse un court instant au personnage 3D pour se charger (sinon le coureur de secours prend le relais).
      await Promise.race([engine.current.ready, new Promise((resolve) => setTimeout(resolve, 4000))])
      if (request !== runRequest.current || !engine.current) return
      engine.current.start()
      if (document.hidden) {
        engine.current.pause()
        moveTo('paused')
        setAnnouncement('Course en pause.')
        return
      }
      moveTo('running')
      setAnnouncement('C’est parti !')
    } catch {
      setAnnouncement('La 3D est indisponible.')
      moveTo('unavailable')
    }
  }, [moveTo, playSound])

  const togglePause = useCallback(() => {
    if (current.current === 'running') {
      engine.current?.pause()
      moveTo('paused')
      setAnnouncement('Course en pause.')
    } else if (current.current === 'paused') {
      engine.current?.resume()
      moveTo('running')
      setAnnouncement('Course reprise.')
    }
  }, [moveTo])

  const goToMenu = () => {
    if (current.current === 'paused') {
      const result = engine.current?.getStats()
      if (result) setBest((record) => Math.max(record, result.score))
      setStats(emptyStats)
    }
    engine.current?.pause()
    moveTo('ready')
    requestAnimationFrame(() => action.current?.focus({ preventScroll: true }))
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable]')) return
      const state = current.current
      const buttonFocused = target instanceof HTMLElement && target.closest('button, a')
      if (event.code === 'Escape' && expanded) {
        setExpanded(false)
        return
      }
      if (event.code === 'Escape' || event.code === 'KeyP') {
        if (state !== 'running' && state !== 'paused') return
        event.preventDefault()
        if (!event.repeat) togglePause()
        return
      }
      if (state === 'running') {
        const direction = directions[event.key] ?? (event.code === 'Space' && !buttonFocused ? 'up' : undefined)
        if (!direction) return
        event.preventDefault()
        if (!event.repeat) engine.current?.input(direction)
      } else if (event.code === 'Space' && !buttonFocused && !event.repeat) {
        if (state === 'paused') { event.preventDefault(); togglePause() }
        if (state === 'ready' || state === 'over') { event.preventDefault(); void start() }
      }
    }
    const onHidden = () => { if (document.hidden && current.current === 'running') togglePause() }
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [expanded, start, togglePause])

  // Précharge le personnage 3D pendant que le joueur lit l'écran d'accueil.
  useEffect(() => { void fetch('/models/runner.glb').catch(() => {}) }, [])

  useEffect(() => () => {
    ++runRequest.current
    engine.current?.destroy()
    engine.current = null
    if (audio.current) void audio.current.close().catch(() => {})
    audio.current = null
  }, [])

  useEffect(() => {
    if (phase === 'running') stage.current?.focus({ preventScroll: true })
    if (phase === 'over' || phase === 'paused' || phase === 'unavailable') action.current?.focus({ preventScroll: true })
  }, [phase])

  useEffect(() => {
    if (!expanded) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [expanded])

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (current.current !== 'running' || !event.isPrimary || event.pointerType === 'mouse') return
    if ((event.target as HTMLElement).closest('button')) return
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const origin = gesture.current
    if (origin?.id !== event.pointerId) return
    gesture.current = null
    const horizontal = event.clientX - origin.x
    const vertical = event.clientY - origin.y
    if (Math.max(Math.abs(horizontal), Math.abs(vertical)) < 23) {
      engine.current?.input('up')
    } else if (Math.abs(horizontal) > Math.abs(vertical)) {
      engine.current?.input(horizontal < 0 ? 'left' : 'right')
    } else {
      engine.current?.input(vertical < 0 ? 'up' : 'down')
    }
  }

  const hasRun = phase === 'running' || phase === 'paused' || phase === 'over'

  return (
    <div className="dakar-page" id="haut">
      <header className="topbar" inert={expanded}>
        <div className="dakar-container topbar-inner">
          <a className="brand" href="#haut" aria-label="Dakar Run, haut de page">
            <span className="brand-icon"><Emblem /></span>
            <span>DAKAR<span className="brand-accent">RUN</span></span>
          </a>
          <nav className="top-nav" aria-label="Navigation principale">
            <a className="nav-play" href="#jeu"><Play size={13} /> Jouer</a>
            <a href="#commandes"><Keyboard size={15} /> Commandes</a>
          </nav>
          <div className="top-actions">
            <span className="country"><Flag /> <span>SÉNÉGAL</span></span>
            <button className="icon-button sound-button" type="button" onClick={toggleSound} aria-label={sound ? 'Couper le son' : 'Activer le son'} aria-pressed={sound} title={sound ? 'Couper le son' : 'Activer le son'}>
              {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main className="dakar-container dakar-main">
        <section className="hero-heading" aria-labelledby="titre" inert={expanded}>
          <div>
            <p className="eyebrow"><span /> ARCADE <b>/</b> COURSE INFINIE</p>
            <h1 id="titre">DAKAR <em>RUN</em><span className="title-period">.</span></h1>
            <p className="hero-description">Faufile-toi entre les cars rapides, ramasse les pièces<br className="desktop-break" /> et bats ton record dans les rues de Dakar.</p>
          </div>
          <div className="hero-location" aria-label="Dakar, Sénégal">
            <span className="location-icon"><MapPin size={19} /></span>
            <div><strong>DAKAR, SÉNÉGAL</strong><span>14°41′ N &nbsp; 17°27′ O</span></div>
          </div>
        </section>

        <div className="arcade-grid">
          <div className="game-column">
            <section id="jeu" ref={stage} tabIndex={-1} aria-label="Circuit de Dakar Run" className={`game-stage ${expanded ? 'stage-expanded' : ''} ${phase === 'running' ? 'stage-running' : ''}`} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { gesture.current = null }}>
              <picture className="game-cover" hidden={hasRun}>
                {!import.meta.env.DEV && <source srcSet={coverUrl(720)} media="(max-width: 625px)" />}
                <img src={import.meta.env.DEV ? coverPath : coverUrl(1344)} alt="" fetchPriority="high" onError={(event) => {
                  if (!event.currentTarget.src.endsWith(coverPath)) {
                    const source = event.currentTarget.previousElementSibling
                    source?.removeAttribute('srcset')
                    event.currentTarget.src = coverPath
                  }
                }} />
              </picture>
              <div className="canvas-host" ref={canvasHost} hidden={!hasRun} aria-hidden="true" />
              <div className={`stage-shade ${phase === 'paused' || phase === 'over' ? 'shade-modal' : ''}`} />
              <div className="stage-top">
                {hasRun ? <div className="game-hud"><span><Gauge size={16} /> {numberFormat.format(stats.score)}</span><span><Coins size={16} /> {stats.coins}</span></div> : <span className="track-badge"><MapPin size={13} /> DAKAR <b>/</b> LE PLATEAU</span>}
                <div className="stage-actions">
                  {(phase === 'running' || phase === 'paused') && <button type="button" className="icon-button glass-button" onClick={togglePause} title={phase === 'paused' ? 'Reprendre' : 'Mettre en pause'} aria-label={phase === 'paused' ? 'Reprendre' : 'Mettre en pause'}>{phase === 'paused' ? <Play size={17} /> : <Pause size={17} />}</button>}
                  <button type="button" className="icon-button glass-button" onClick={() => setExpanded((value) => !value)} title={expanded ? 'Réduire le jeu' : 'Agrandir le jeu'} aria-label={expanded ? 'Réduire le jeu' : 'Agrandir le jeu'} aria-pressed={expanded}>{expanded ? <Minimize size={17} /> : <Maximize size={17} />}</button>
                </div>
              </div>

              {(phase === 'ready' || phase === 'loading') && <div className="stage-intro">
                <button ref={action} className="play-button" type="button" disabled={phase === 'loading'} onClick={() => void start()}>
                  {phase === 'loading' ? <span className="loader" /> : <Play size={19} fill="currentColor" />}
                  {phase === 'loading' ? 'CHARGEMENT…' : 'JOUER MAINTENANT'}
                </button>
                <p className="start-hint"><span className="desktop-hint">Appuie sur <kbd>ESPACE</kbd> pour démarrer</span><span className="touch-hint">Glisse le doigt pour diriger ton coureur</span></p>
              </div>}

              {(phase === 'over' || phase === 'paused' || phase === 'unavailable') && <div className="stage-menu">
                <span className="menu-kicker"><span /> {phase === 'over' ? 'RÉSULTAT' : phase === 'paused' ? 'COURSE SUSPENDUE' : 'DAKAR RUN'}</span>
                <h2>{phase === 'over' ? 'FIN DE COURSE' : phase === 'paused' ? 'EN PAUSE' : '3D INDISPONIBLE'}</h2>
                <p>{phase === 'over' ? <><strong>{numberFormat.format(stats.score)}</strong> pts <span className="result-divider">/</span> {numberFormat.format(stats.distance)} m <span className="result-divider">/</span> {stats.coins} pièces</> : phase === 'paused' ? 'La rue t’attend.' : 'Active l’accélération graphique ou essaie un navigateur compatible WebGL 2.'}</p>
                <button ref={action} type="button" className="play-button" onClick={phase === 'paused' ? togglePause : () => void start()}>
                  {phase === 'paused' ? <Play size={18} fill="currentColor" /> : <RotateCcw size={17} />}
                  {phase === 'paused' ? 'REPRENDRE' : phase === 'over' ? 'REJOUER' : 'RÉESSAYER'}
                </button>
                <button type="button" className="menu-back" onClick={goToMenu}>Retour au menu</button>
              </div>}
              <span className="sr-only" role="status">{announcement}</span>
              {phase === 'running' && <span className="run-cue" aria-hidden="true"><span className="desktop-hint">← → Changer de voie &nbsp;·&nbsp; ↑ Sauter &nbsp;·&nbsp; ↓ Glisser</span><span className="touch-hint">Glisse le doigt pour esquiver</span></span>}
            </section>
            <div className="track-caption" inert={expanded}><span><i /> <strong>PARCOURS 01</strong> <b>/</b> LES RUES DU PLATEAU</span><span><span className="caption-dot" /> SOLO <b>·</b> COURSE SANS FIN</span></div>
          </div>

          <aside className="side-column" aria-label="Informations de jeu" inert={expanded}>
            <section className="feature-panel score-panel" aria-labelledby="scores-title">
              <div className="panel-header"><span className="panel-symbol"><Trophy size={17} /></span><h2 id="scores-title">SCORES</h2><span className="panel-index">01</span></div>
              <div className="record">
                <p>RECORD DE SESSION</p>
                <div><strong>{best ? numberFormat.format(best) : '000'}</strong><span>PTS</span></div>
              </div>
              <div className="stat-grid">
                <div><span><Gauge size={14} /> DISTANCE</span><p>{numberFormat.format(stats.distance)} <small>m</small></p></div>
                <div><span><Coins size={14} /> PIÈCES</span><p>{numberFormat.format(stats.coins)}</p></div>
              </div>
            </section>

            <section className="feature-panel controls-panel" id="commandes" aria-labelledby="controls-title">
              <div className="panel-header"><span className="panel-symbol"><Keyboard size={17} /></span><h2 id="controls-title">COMMANDES</h2><span className="panel-index">02</span></div>
              <dl className="key-list">
                <div><dt>Changer de voie</dt><dd><kbd aria-label="Flèche gauche"><ArrowLeft size={15} /></kbd><kbd aria-label="Flèche droite"><ArrowRight size={15} /></kbd></dd></div>
                <div><dt>Sauter</dt><dd><kbd aria-label="Flèche haut"><ArrowUp size={15} /></kbd></dd></div>
                <div><dt>Glisser</dt><dd><kbd aria-label="Flèche bas"><ArrowDown size={15} /></kbd></dd></div>
                <div><dt>Mettre en pause</dt><dd><kbd>ÉCHAP</kbd></dd></div>
              </dl>
              <p className="mobile-note"><Smartphone size={14} /> <span>Sur mobile, glisse dans le sens voulu.</span></p>
            </section>
          </aside>
        </div>

        <div className="tip-line" inert={expanded}><CircleHelp size={15} /><p><strong>Astuce :</strong> saute par-dessus les barrières et glisse sous les banderoles.</p><a href="#jeu">Sur la piste <ChevronRight size={13} /></a></div>
      </main>

      <footer className="dakar-container footer" inert={expanded}><span><Emblem /> <strong>DAKAR RUN</strong></span><span>INSPIRÉ PAR DAKAR <Flag /></span></footer>
    </div>
  )
}
