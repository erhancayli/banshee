import { AppStateProvider, useAppState } from './AppState'
import { guardRoute, navigate, routeHash, useHashRoute } from './router'
import { Menu } from '../components/Menu'
import SeancePage from '../pages/SeancePage'
import MachineCardPage from '../pages/MachineCardPage'
import ListenPage from '../pages/ListenPage'
import DiagnosisPage from '../pages/DiagnosisPage'
import GrimoirePage from '../pages/GrimoirePage'
import GhostLabPage from '../pages/GhostLabPage'
import type { GhostResult } from '../pages/GhostLabPage'

function Shell() {
  const app = useAppState()
  const route = guardRoute(useHashRoute(), app.analysis !== null)

  const onGhostResult = (r: GhostResult) => {
    app.setCurrentMachine(r.profile, 'ghost')
    app.setAnalysis(r.analysis)
    navigate(routeHash({ name: 'diagnosis' }))
  }

  let page
  switch (route.name) {
    case 'home':
      page = <SeancePage />
      break
    case 'not-found':
      page = <SeancePage notFound />
      break
    case 'machine-new':
      page = <MachineCardPage />
      break
    case 'machine':
      page = <MachineCardPage machineId={route.id} />
      break
    case 'listen':
      page = <ListenPage machineId={route.machineId} />
      break
    case 'diagnosis':
      page = <DiagnosisPage />
      break
    case 'grimoire':
      page = <GrimoirePage pageId={route.id} />
      break
    case 'ghost-lab':
      page = <GhostLabPage onResult={onGhostResult} />
      break
  }

  return (
    <div className="page">
      <header className="app-header">
        <Menu engineerMode={app.engineerMode} onToggleEngineer={app.setEngineerMode} />
      </header>
      {page}
    </div>
  )
}

export function App() {
  return (
    <AppStateProvider>
      <Shell />
    </AppStateProvider>
  )
}
