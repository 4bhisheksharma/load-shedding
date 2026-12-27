import '@fontsource-variable/teko/index.css'
import '@fontsource/mukta/400.css'
import '@fontsource/mukta/600.css'
import './kit/kit.css'
import './app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
