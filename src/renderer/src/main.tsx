import {loadBrowserDemo} from './demo-data'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'
import './workspace.css'

async function mount():Promise<void> {
  if(!window.diskCollie)await loadBrowserDemo()
  ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
}
void mount()
