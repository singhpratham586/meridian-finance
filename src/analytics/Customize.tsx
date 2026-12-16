import { useRef } from 'react'
import { ChevronDown, ChevronUp, PanelsTopLeft, X } from 'lucide-react'
import { label, titles, type Profile, type View } from './model'
import { shift, sizes, toggle, type Active, type Layout, type Size } from './layout'
import './customize.css'

type Props = {
  view: View
  profile: Profile
  active: Active
  layout: Layout
  save: (next:Layout) => void
  persisted: boolean
}
export function Customize({view,profile,active,layout,save,persisted}:Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const {kpis,visible,enabled,width} = active
  const widgets = [...visible,...enabled.filter(id => !visible.includes(id))]
  const close = () => dialog.current?.close()
  return <>
    <button className="btn ma-configure" onClick={() => dialog.current?.showModal()}>
      <PanelsTopLeft size={15} /> Customize
    </button>
    <dialog className="ma-layout" ref={dialog} aria-label="Customize dashboard">
      <div className="ma-layout-bar">
        <strong>Customize {view}</strong>
        <button className="ma-icon" aria-label="Close" onClick={close}><X size={16}/></button>
      </div>
      <div className="ma-layout-body">
        {view !== 'forecast' && profile.metrics.length > 0 && <>
          <h3>Key indicators</h3>
          <div className="ma-choices">
            {profile.metrics.map(k => <label key={k}>
              <input type="checkbox" checked={kpis.includes(k)}
                onChange={() => save({...layout,kpis:toggle(kpis,k)})}/>
              {label(k)}
            </label>)}
          </div>
        </>}
        <h3>Widgets</h3>
        {widgets.map((id,i) => {
          const checked = visible.includes(id)
          const name = titles[id]
          return <div key={id} className="ma-row">
            <label>
              <input type="checkbox" checked={checked}
                onChange={() => save({...layout,widgets:toggle(visible,id)})}/>
              {name}
            </label>
            {checked && <>
              <select value={width(id)} aria-label={name + ' width'}
                onChange={e => save({...layout,widths:{...layout.widths,[id]:e.target.value as Size}})}>
                {Object.entries(sizes).map(([value,name]) => <option key={value} value={value}>{name}</option>)}
              </select>
              <button className="ma-icon" disabled={!i} aria-label={'Move ' + name + ' up'}
                onClick={() => save({...layout,widgets:shift(visible,i,-1)})}>
                <ChevronUp size={16}/>
              </button>
              <button className="ma-icon" disabled={i === visible.length-1} aria-label={'Move ' + name + ' down'}
                onClick={() => save({...layout,widgets:shift(visible,i,1)})}>
                <ChevronDown size={16}/>
              </button>
            </>}
          </div>
        })}
      </div>
      <div className="ma-layout-bar">
        <button className="btn" onClick={() => save({})}>Reset</button>
        <small>{persisted ? 'Saved in this browser' : 'Storage unavailable. Changes apply to this session.'}</small>
        <button className="btn primary" onClick={close}>Done</button>
      </div>
    </dialog>
  </>
}
