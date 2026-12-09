// Worry Walnuts / 盘它 (pan.integ.life): a pair of collector's walnuts in a wooden dish. Circle to roll them.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu, pillClass } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { applyMeta, t, tx } from './i18n'
import { startAnalytics } from './analytics'
import { trackLanding } from './share'
import { startGame } from './game'
import { yd } from './model'
import { live } from './share'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'

/** CSS px from the top for the hint. On a phone its default place (80 px from the bottom) is across the corner of
 *  the newspaper; it goes on the bare stone between the dish and the paper. A wide screen keeps the default. */
const hintTopFor = (): number | undefined => (window.innerWidth < 600 ? Math.round(window.innerHeight * 0.8) : undefined)

export default function App() {
  const table = useRef<HTMLCanvasElement>(null)
  const nuts = useRef<HTMLCanvasElement>(null)
  const [days, setDays] = useState(0)
  const [touched, setTouched] = useState(false)
  const [hintTop, setHintTop] = useState(hintTopFor)
  useEffect(() => {
    const on = () => setHintTop(hintTopFor())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const [card, setCard] = useState<string | null>(null)
  const [line, setLine] = useState<{ text: string; id: number; ms: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    applyMeta('pan')
    if (!SHOT) {
      startAnalytics('pan')
      trackLanding()
    }
    const g = startGame(table.current!, nuts.current!, {
      onReady(info) {
        document.body.dataset.gl = info.gl ? '1' : '0'
        if (SHOT === 'card') {
          // the 包浆鉴定书 at a year, shown full screen
          void import('./card').then(async (m) => {
            const cd = await m.makeCard('pan', { snap: live.snap?.() ?? null, data: { d: 365, g: 2, c: 0, r: 12 } })
            setCard(cd.url)
            document.body.dataset.ready = '1'
          })
          return
        }
        document.body.dataset.ready = '1'
      },
      onDays: (d) => setDays(Math.floor(d)),
      onFirst: () => setTouched(true),
      onLine(key, vars, ms) {
        setLine({ text: tx(key, vars), id: performance.now(), ms })
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => setLine(null), ms)
      },
    })
    return () => g.dispose()
  }, [])
  const [y, d] = yd(days)
  const ui = !SHOT
  return (
    <>
      <canvas ref={table} />
      <canvas ref={nuts} className="pointer-events-none fixed" />
      <div className={`pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none ${SHOT === 'card' || OG ? 'hidden' : ''}`}>
        <span className={`${pillClass('pan')} tabular-nums`}>{t('pan_count', { y, d })}</span>
      </div>
      {OG && (
        <div className="pointer-events-none fixed inset-y-0 left-0 flex w-[44%] flex-col justify-center gap-3 pl-[5%] text-[#FBF3E2]">
          <div className="text-[68px] font-extrabold leading-none tracking-tight [text-shadow:0_2px_12px_rgba(0,0,0,.35)]">{t('name_pan')}</div>
          <div className="max-w-[17ch] text-[26px] leading-snug text-[#FBF3E2]/90 [text-shadow:0_1px_8px_rgba(0,0,0,.35)]">{t('pan_l7')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#F2D6A2]">pan.integ.life</div>
        </div>
      )}
      {card && <div className="fixed inset-0 z-30 bg-[#6E7073]"><img src={card} alt="" className="absolute inset-0 m-auto max-h-full max-w-full object-contain" /></div>}
      {ui && line && (
        <div key={line.id} style={{ animationDuration: `${line.ms}ms` }} className="pan-line pointer-events-none fixed inset-x-0 top-[4.25rem] z-10 flex justify-center px-6 select-none">
          <span className="max-w-[340px] rounded-2xl bg-[#FBF3E2]/92 px-3.5 py-1.5 text-center text-[16px] font-medium tracking-wide text-[#3A1A0C] shadow-[0_4px_14px_rgba(58,26,12,.16)]">{line.text}</span>
        </div>
      )}
      {ui && <Hint text={t('hint_pan')} hidden={touched} toy="pan" top={hintTop} />}
      {!(SHOT && (Q.has('bare') || OG || SHOT === 'card')) && <MoreMenu current="pan" />}
    </>
  )
}
