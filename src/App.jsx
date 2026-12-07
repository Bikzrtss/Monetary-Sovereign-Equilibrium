import { lazy, Suspense, useState } from 'react';
import { LangProvider } from './lib/i18n.jsx';
import { ScenarioProvider } from './lib/store.jsx';
import { Nav, TickerTape, Urgency } from './components/Chrome.jsx';
import Hero from './components/Hero.jsx';
import Transmission from './components/Transmission.jsx';
import Diagnosis from './components/Diagnosis.jsx';
import ContagionMap from './components/ContagionMap.jsx';
import BentoHud from './components/BentoHud.jsx';
import PolicySection from './components/PolicySection.jsx';
import Methodology from './components/Methodology.jsx';
import CommandPalette from './components/CommandPalette.jsx';

const Manifold3D = lazy(() => import('./components/Manifold3D.jsx'));

export default function App() {
  const [anonymousMode, setAnonymousMode] = useState(false);

  return (
    <LangProvider>
      <ScenarioProvider>
        <div className="noise min-h-screen text-ink">
          <a
            href="#simulator"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-emerald focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:text-void"
          >
            Langsung ke simulator utama / Skip to simulator
          </a>
          <Nav />
          <main>
            <Hero />
            <TickerTape />
            <Urgency />
            <Transmission />
            <Diagnosis />
            <ContagionMap />
            <BentoHud />
            <Suspense
              fallback={
                <div className="mx-auto max-w-frame px-4 py-24 font-mono text-xs text-dim md:px-8">
                  Memuat instrumen topologi 3D WebGL / Loading 3D WebGL manifold...
                </div>
              }
            >
              <Manifold3D />
            </Suspense>
            <PolicySection />
            <Methodology anonymousMode={anonymousMode} onToggleAnonymous={() => setAnonymousMode((a) => !a)} />
          </main>
          <CommandPalette anonymousMode={anonymousMode} onToggleAnonymous={() => setAnonymousMode((a) => !a)} />
        </div>
      </ScenarioProvider>
    </LangProvider>
  );
}
