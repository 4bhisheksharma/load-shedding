import '@fontsource-variable/teko/index.css'
import '@fontsource/mukta/400.css'
import '@fontsource/mukta/600.css'
import './kit/kit.css'
import './app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { NotFound } from './kit/NotFound.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <NotFound
      siteName="Load Shedding"
      headline="Power is out on this page"
      note="This corner went dark before sunset. Head back home."
    />
  </StrictMode>,
)
