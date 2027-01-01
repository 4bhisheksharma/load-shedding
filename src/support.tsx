import '@fontsource-variable/teko/index.css'
import '@fontsource/mukta/400.css'
import '@fontsource/mukta/600.css'
import './kit/kit.css'
import './app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Support } from './kit/Support.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Support siteName="Load Shedding" />
  </StrictMode>,
)
