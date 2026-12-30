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
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setTab('simulator')}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Digital Modulation Simulator
          </button>

          {/* Zone 2: 5 concise single-line text nav tabs */}
          <nav
            aria-label="Primary views"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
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

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setAdvisorOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Choose the right modulation
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-100 px-3 py-1.5 flex items-center gap-1 overflow-x-auto"
        >
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6">
        {/* Quiet unboxed metadata line */}
        <div className="mb-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
          <span className="font-medium text-slate-700">Group 7</span>
          <span aria-hidden="true">·</span>
          <span>BPSK, QPSK, 8-PSK, 16-QAM, 16-PSK</span>
          <span aria-hidden="true">·</span>
          <span>Gray Mapping</span>
          <span aria-hidden="true">·</span>
          <span>Es = 1 Normalized Energy</span>
          <span aria-hidden="true">·</span>
          <span>In-Browser Web Worker AWGN Engine</span>
        </div>

        {tab === 'simulator' && <SimulatorView />}
        {tab === 'group7' && <Group7View />}
        {tab === 'comparison' && <ComparisonView />}
        {tab === 'cost' && <CostView />}
        {tab === 'validation' && <ValidationView />}
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white mt-10">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Digital Modulation Simulator (Group 7)</span>
          <span>
            All Monte Carlo simulations run locally in your browser · AWGN model
            ignores fading and interference
          </span>
        </div>
      </footer>

      <AdvisorModal open={advisorOpen} onClose={() => setAdvisorOpen(false)} />
    </div>
  );
}
