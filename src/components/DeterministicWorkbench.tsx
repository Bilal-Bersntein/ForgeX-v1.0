import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import {
  runAndroidReadinessCheck,
  runContrastAndSafeZoneCheck,
  runGameFrameBudgetCheck,
  runTitaniumSecretGate,
  runTradeMathCalculator,
} from '../core/deterministicTools';
import type { DeterministicReport, QuartzModeId } from '../types/quartz';

interface DeterministicWorkbenchProps {
  activeMode: QuartzModeId;
  activeDraft: string;
  onPostReport: (report: DeterministicReport) => void;
}

export function DeterministicWorkbench({
  activeMode,
  activeDraft,
  onPostReport,
}: DeterministicWorkbenchProps) {
  // Chat — TradeMath
  const [fobUsd, setFobUsd] = useState('12500.00');
  const [freightUsd, setFreightUsd] = useState('1450.00');
  const [insuranceUsd, setInsuranceUsd] = useState('185.50');
  const [dutyRate, setDutyRate] = useState('7.5');
  const [units, setUnits] = useState('250');

  // Code — Titanium Secret Gate
  const [codeSample, setCodeSample] = useState('');

  // Media — Contrast Check
  const [fgHex, setFgHex] = useState('#090D16');
  const [bgHex, setBgHex] = useState('#EA580C');

  // Apps — Release Gate
  const [targetSdk, setTargetSdk] = useState('35');
  const [touchDp, setTouchDp] = useState('48');
  const [hasRecovery, setHasRecovery] = useState(true);
  const [hasSecrets, setHasSecrets] = useState(false);

  // Games — Frame Budget
  const [targetFps, setTargetFps] = useState('60');
  const [fixedStepMs, setFixedStepMs] = useState('16');
  const [maxDeltaMs, setMaxDeltaMs] = useState('50');

  const [lastReport, setLastReport] = useState<DeterministicReport | null>(null);

  const handleRun = () => {
    let report: DeterministicReport;
    switch (activeMode) {
      case 'chat':
        report = runTradeMathCalculator({
          fobUsd,
          freightUsd,
          insuranceUsd,
          dutyRatePercent: dutyRate,
          units,
        });
        break;
      case 'code':
        report = runTitaniumSecretGate(codeSample.trim() || activeDraft);
        break;
      case 'media':
        report = runContrastAndSafeZoneCheck(fgHex, bgHex);
        break;
      case 'apps':
        report = runAndroidReadinessCheck({
          targetSdk: Number(targetSdk) || 0,
          touchTargetDp: Number(touchDp) || 0,
          hasErrorRecovery: hasRecovery,
          hasHardcodedSecrets: hasSecrets,
        });
        break;
      case 'games':
        report = runGameFrameBudgetCheck({
          targetFps: Number(targetFps) || 0,
          fixedStepMs: Number(fixedStepMs) || 0,
          maxDeltaClampMs: Number(maxDeltaMs) || 0,
        });
        break;
    }
    setLastReport(report);
  };

  const titleByMode: Record<QuartzModeId, string> = {
    chat: 'TradeMath Calculator',
    code: 'Titanium Secret Gate',
    media: 'WCAG Contrast Checker',
    apps: 'Android 10.21.0 Gate',
    games: '60fps Frame Verifier',
  };

  const inputClass =
    'w-full rounded-lg border border-[#334155] bg-[#0B1120] px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC] focus:border-[#2563EB] focus:outline-none';

  return (
    <section className="border-t border-[#334155]/80 pt-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#F8FAFC]">
          {titleByMode[activeMode]}
        </h3>
        <span className="font-mono text-[11px] text-[#94A3B8]">
          Deterministic · $0.0000
        </span>
      </div>
      <p className="mt-1 text-xs text-[#94A3B8]">
        Runs locally with exact math and zero AI credits. Failed checks never report ready.
      </p>

      <div className="mt-3 space-y-2.5">
        {activeMode === 'chat' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-[#CBD5E1]">
              FOB (USD)
              <input
                type="text"
                value={fobUsd}
                onChange={(e) => setFobUsd(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-[11px] text-[#CBD5E1]">
              Freight (USD)
              <input
                type="text"
                value={freightUsd}
                onChange={(e) => setFreightUsd(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-[11px] text-[#CBD5E1]">
              Insurance (USD)
              <input
                type="text"
                value={insuranceUsd}
                onChange={(e) => setInsuranceUsd(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-[11px] text-[#CBD5E1]">
              Duty (%)
              <input
                type="text"
                value={dutyRate}
                onChange={(e) => setDutyRate(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="col-span-2 block text-[11px] text-[#CBD5E1]">
              Units (integer)
              <input
                type="text"
                value={units}
                onChange={(e) => setUnits(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
          </div>
        )}

        {activeMode === 'code' && (
          <label className="block text-[11px] text-[#CBD5E1]">
            Snippet to scan (or uses current composer draft)
            <textarea
              rows={3}
              value={codeSample}
              onChange={(e) => setCodeSample(e.target.value)}
              placeholder="Paste snippet to check for literal API keys, private keys, or unsafe HTML sinks…"
              className={`mt-1 resize-none ${inputClass}`}
            />
          </label>
        )}

        {activeMode === 'media' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-[#CBD5E1]">
              Foreground Hex
              <input
                type="text"
                value={fgHex}
                onChange={(e) => setFgHex(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-[11px] text-[#CBD5E1]">
              Background Hex
              <input
                type="text"
                value={bgHex}
                onChange={(e) => setBgHex(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
          </div>
        )}

        {activeMode === 'apps' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] text-[#CBD5E1]">
                targetSdk
                <input
                  type="number"
                  value={targetSdk}
                  onChange={(e) => setTargetSdk(e.target.value)}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
              <label className="block text-[11px] text-[#CBD5E1]">
                Min Touch (dp)
                <input
                  type="number"
                  value={touchDp}
                  onChange={(e) => setTouchDp(e.target.value)}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
            </div>
            <label className="flex min-h-[36px] items-center gap-2 text-xs text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={hasRecovery}
                onChange={(e) => setHasRecovery(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
              <span>Explicit Retry / Fallback wired</span>
            </label>
            <label className="flex min-h-[36px] items-center gap-2 text-xs text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={hasSecrets}
                onChange={(e) => setHasSecrets(e.target.checked)}
                className="h-4 w-4 accent-[#DC2626]"
              />
              <span>Simulate hardcoded secret leak</span>
            </label>
          </div>
        )}

        {activeMode === 'games' && (
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-[11px] text-[#CBD5E1]">
              Target FPS
              <input
                type="number"
                value={targetFps}
                onChange={(e) => setTargetFps(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-[11px] text-[#CBD5E1]">
              Step (ms)
              <input
                type="number"
                value={fixedStepMs}
                onChange={(e) => setFixedStepMs(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-[11px] text-[#CBD5E1]">
              Clamp (ms)
              <input
                type="number"
                value={maxDeltaMs}
                onChange={(e) => setMaxDeltaMs(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
          </div>
        )}

        <button
          type="button"
          onClick={handleRun}
          className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl border border-[#2563EB] bg-[#2563EB]/15 px-3 py-2 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#2563EB]/25"
        >
          Run Deterministic Check
        </button>
      </div>

      {lastReport && (
        <div className="mt-3 rounded-xl border border-[#334155] bg-[#111827] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              {lastReport.verdict === 'passed' ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-300">Passed</span>
                </>
              ) : lastReport.verdict === 'blocked' ? (
                <>
                  <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span className="text-amber-300">Blocked</span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 text-red-400" aria-hidden="true" />
                  <span className="text-red-300">Failed</span>
                </>
              )}
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#94A3B8]">
              {lastReport.durationMs}ms
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
            {lastReport.summary}
          </p>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-[#1E293B] pt-2">
            {lastReport.metrics.map((metric) => (
              <div key={metric.label}>
                <p className="text-[10px] text-[#94A3B8]">{metric.label}</p>
                <p className="font-mono text-xs font-semibold tabular-nums text-[#F8FAFC]">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onPostReport(lastReport)}
            className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center rounded-lg bg-[#1E293B] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:bg-[#334155]"
          >
            Post report to {activeMode} thread
          </button>
        </div>
      )}
    </section>
  );
}
