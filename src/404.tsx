import '@fontsource-variable/teko/index.css'
import '@fontsource/mukta/400.css'
import '@fontsource/mukta/600.css'
import './kit/kit.css'
import './app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { NotFound } from './kit/NotFound.tsx'
import { Scene, Zero } from './Lost.tsx'
import './lost.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <NotFound
      siteName="Load Shedding"
      headline="The power’s gone on this page"
      note="It isn’t on the timetable, either. Try the bulb."
      act="Switch the light on or off"
      zero={<Zero />}
      scene={<Scene />}
    />
  </StrictMode>,
)
