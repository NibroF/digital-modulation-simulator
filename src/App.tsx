import { useState } from 'react';
import { SimulatorView } from './components/SimulatorView';
import { Group7View } from './components/Group7View';
import { ComparisonView } from './components/ComparisonView';
import { CostView } from './components/CostView';
import { ValidationView } from './components/ValidationView';
import { AdvisorModal } from './components/AdvisorModal';

type TabId = 'simulator' | 'group7' | 'comparison' | 'cost' | 'validation';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'simulator', label: 'Simulator' },
  { id: 'group7', label: 'Group 7' },
  { id: 'comparison', label: 'Comparison' },
  { id: 'cost', label: 'Cost' },
  { id: 'validation', label: 'Validation' },
];

export default function App() {
  const [tab, setTab] = useState<TabId>('simulator');
  const [advisorOpen, setAdvisorOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      {/* Responsive header: clean 3-zone row on laptop/desktop, stacked non-clipping layout on phone */}
      <header className="md:sticky md:top-0 z-30 bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          {/* Desktop / Laptop 3-zone single row */}
          <div className="hidden lg:flex h-16 items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => setTab('simulator')}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer hover:text-blue-700 transition-colors"
            >
              Digital Modulation Simulator
            </button>

            <nav
              aria-label="Primary views"
              className="flex items-center gap-7 text-sm font-medium"
            >
              {TABS.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`py-5 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                      active
                        ? 'text-blue-600 border-blue-600'
                        : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setAdvisorOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 shadow-xs cursor-pointer"
            >
              Choose the right modulation
            </button>
          </div>

          {/* Phone / Tablet responsive layout with zero cut-off text or buttons */}
          <div className="lg:hidden py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setTab('simulator')}
                className="text-base font-bold tracking-tight text-slate-900 text-left leading-snug cursor-pointer"
              >
                Digital Modulation Simulator
              </button>
              <button
                type="button"
                onClick={() => setAdvisorOpen(true)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
              >
                Choose the right modulation
              </button>
            </div>

            <nav
              aria-label="Mobile and tablet navigation"
              className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100"
            >
              {TABS.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[38px] cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {/* Quiet unboxed context summary */}
        <div className="mb-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">Group 7</span>
          <span aria-hidden="true">·</span>
          <span>BPSK, QPSK, 8-PSK, 16-QAM, 16-PSK</span>
          <span aria-hidden="true">·</span>
          <span>Gray Mapping</span>
          <span aria-hidden="true">·</span>
          <span>Es = 1 Normalized Energy</span>
          <span aria-hidden="true">·</span>
          <span>Client-Side Web Worker</span>
        </div>

        {tab === 'simulator' && <SimulatorView />}
        {tab === 'group7' && <Group7View />}
        {tab === 'comparison' && <ComparisonView />}
        {tab === 'cost' && <CostView />}
        {tab === 'validation' && <ValidationView />}
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white mt-10">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-medium text-slate-700">
            Digital Modulation Simulator (Group 7)
          </span>
          <span>
            100% client-side in your browser · No server or API calls · AWGN
            ignores fading and interference
          </span>
        </div>
      </footer>

      <AdvisorModal open={advisorOpen} onClose={() => setAdvisorOpen(false)} />
    </div>
  );
}
