// Worry Walnuts / 盘它 (pan.integ.life): a pair of collector's walnuts in a wooden dish. Circle to roll them.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu, pillClass } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { applyMeta, t } from './i18n'
import { startGame } from './game'
import { yd } from './model'
import { live } from './share'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')

export default function App() {
  const table = useRef<HTMLCanvasElement>(null)
  const nuts = useRef<HTMLCanvasElement>(null)
  const [days, setDays] = useState(0)
  const [touched, setTouched] = useState(false)
  const [card, setCard] = useState<string | null>(null)
  useEffect(() => {
    applyMeta('pan')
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
    })
    return () => g.dispose()
  }, [])
  const [y, d] = yd(days)
  const ui = !SHOT
  return (
    <>
      <canvas ref={table} />
      <canvas ref={nuts} className="pointer-events-none fixed" />
      <div className={`pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none ${SHOT === 'card' ? 'hidden' : ''}`}>
        <span className={`${pillClass('pan')} tabular-nums`}>{t('pan_count', { y, d })}</span>
      </div>
      {card && <div className="fixed inset-0 z-30 bg-[#6E7073]"><img src={card} alt="" className="absolute inset-0 m-auto max-h-full max-w-full object-contain" /></div>}
      {ui && <Hint text={t('hint_pan')} hidden={touched} toy="pan" />}
      {!(SHOT && (Q.has('bare') || SHOT === 'card')) && <MoreMenu current="pan" />}
    </>
  )
}
