import {Component,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource-variable/space-grotesk/index.css'
import './style.css'
import App from './App'

class Boundary extends Component<{children:ReactNode}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(this.state.failed)return <main className="boundary"><h1>This view couldn’t load</h1>
      <p>Reload to restart with example data. Your original files are unchanged.</p>
      <button className="btn primary" onClick={()=>location.reload()}>Reload Meridian</button></main>
    return this.props.children
  }
}
createRoot(document.getElementById('root')!).render(<Boundary><App/></Boundary>)

