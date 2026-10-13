import { getTypographyCssVariables } from '@howaboua/howcode-sdk/ui/typography-scale'
import { createRoot } from 'react-dom/client'
import App from './app.js'
import './style.css'

for (const [name, value] of getTypographyCssVariables())
  document.documentElement.style.setProperty(name, value)
const element = document.getElementById('root')
if (!element) throw new Error('Missing harness root.')
const root = createRoot(element)
root.render(<App />)
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount())
