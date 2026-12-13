import { useEffect, useRef, useState } from 'react';
import { KNIGHT_MOVES, KNIGHT_CLIPS, knightFrame, summarizeRigFrames } from '../effects/knightRigModel.ts';
import type { KnightMove, KnightAction, KnightCast, RigOptions } from '../effects/knightRigModel.ts';
import type { createKnightRigRenderer } from '../effects/knightRigRenderer.ts';
import InfoHint from '../ui/InfoHint.tsx';
import './KnightRigPilot.css';

type Renderer = Awaited<ReturnType<typeof createKnightRigRenderer>>;
type Benchmark = { start: number; seconds: number; intervals: number[]; cpu: number[]; options: RigOptions; width: number; height: number };
type Report = ReturnType<typeof summarizeRigFrames> & { durationSeconds: number; width: number; height: number;
  resolution: number; residentTextureMiB: number; options: RigOptions; userAgent: string; timestamp: string; notes: string };

export default function KnightRigPilot() {
  const [options, setOptions] = useState<RigOptions>(() => ({ mode: 'hybrid', light: true, reflection: true, paused: false,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches }));
  const [status, setStatus] = useState('正在預備角色與招式素材');
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [retry, setRetry] = useState(0);
  const [phone, setPhone] = useState(false), [seconds, setSeconds] = useState(60), [remaining, setRemaining] = useState<number | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [inspectAction, setInspectAction] = useState<KnightAction>('cut'), [inspectAge, setInspectAge] = useState(0);
  const [live, setLive] = useState({ frameP95: 0, cpuP95: 0, residentTextureMiB: 0, resolution: 1 });
  const host = useRef<HTMLDivElement>(null), renderer = useRef<Renderer | null>(null);
  const current = useRef(options), action = useRef<KnightCast | undefined>(undefined);
  const benchmark = useRef<Benchmark | null>(null), clock = useRef(0), wake = useRef<() => void>(() => {});

  useEffect(() => { current.current = options; wake.current(); }, [options]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const abort = new AbortController(); let raf = 0, previous = 0, alive = true, failed = false, lastStats = 0;
    let width = element.clientWidth, height = element.clientHeight;
    let frameSamples: number[] = [], cpuSamples: number[] = [];
    const cancelBenchmark = (message: string) => {
      if (benchmark.current) { benchmark.current = null; setRemaining(null); setStatus(message); }
    };
    const tick = (now: number) => {
      raf = 0; if (!alive || failed || !renderer.current || document.hidden) return;
      const delta = previous ? now - previous : 0; previous = now;
      if (!current.current.paused) clock.current += delta;
      const time = clock.current;
      if (action.current && time - action.current.start >= KNIGHT_CLIPS[action.current.move].end) { action.current = undefined; setBusy(false); }
      const run = benchmark.current;
      if (run && !action.current) {
        const moves: KnightMove[] = ['cut', 'rain', 'halo'];
        action.current = { move: moves[Math.floor((time - run.start) / 2000) % 3], start: time }; setBusy(true);
      }
      const started = performance.now();
      try { renderer.current.draw(time, width, height, current.current, action.current); }
      catch { failed = true; cancelBenchmark('測量已取消'); setReady(false); setStatus('繪圖發生錯誤，請重新載入試作或返回遊戲。'); return; }
      const cpu = performance.now() - started;
      if (delta > 0 && !current.current.paused) { frameSamples.push(delta); cpuSamples.push(cpu); }
      if (run && time - run.start >= 5000 && delta > 0) { run.intervals.push(delta); run.cpu.push(cpu); }
      if (now - lastStats >= 1000) {
        lastStats = now;
        setLive({ ...summarizeRigFrames(frameSamples, cpuSamples), residentTextureMiB: renderer.current.residentTextureMiB, resolution: renderer.current.resolution });
        frameSamples = []; cpuSamples = [];
        if (run) setRemaining(Math.max(0, Math.ceil((run.seconds * 1000 + 5000 - time + run.start) / 1000)));
      }
      if (run && time - run.start >= (run.seconds + 5) * 1000) {
        setReport({ ...summarizeRigFrames(run.intervals, run.cpu), durationSeconds: (time - run.start - 5000) / 1000,
          width: run.width, height: run.height, resolution: renderer.current.resolution, residentTextureMiB: renderer.current.residentTextureMiB,
          options: run.options, userAgent: navigator.userAgent, timestamp: new Date().toISOString(),
          notes: 'Foreground browser RAF intervals; CPU submission is not GPU time. Resident texture estimate excludes filter pools, framebuffers, driver and JS/native heaps. No thermal measurement. Both A/B modes use the same Pixi scene and preloaded assets. 5s warm-up excluded.' });
        benchmark.current = null; setRemaining(null); setStatus('測量完成，可匯出紀錄');
      }
      if (!current.current.paused) raf = requestAnimationFrame(tick);
    };
    wake.current = () => { if (!raf && alive && !failed && !document.hidden) { previous = 0; raf = requestAnimationFrame(tick); } };
    const observer = new ResizeObserver(() => {
      const nextWidth = element.clientWidth, nextHeight = element.clientHeight;
      if (nextWidth !== width || nextHeight !== height) cancelBenchmark('尺寸變更，測量已取消，請重新開始');
      width = nextWidth; height = nextHeight; wake.current();
    }); observer.observe(element);
    const visibility = () => {
      cancelAnimationFrame(raf); raf = 0; previous = 0;
      if (document.hidden) cancelBenchmark('切到背景，測量已取消，避免混入無效數據'); else wake.current();
    };
    document.addEventListener('visibilitychange', visibility);
    void import('../effects/knightRigRenderer.ts').then(module => module.createKnightRigRenderer(element, abort.signal, () => {
      failed = true; cancelAnimationFrame(raf); cancelBenchmark('WebGL 中斷，測量已取消');
      setReady(false); setStatus('WebGL 已中斷，請重新載入試作。正式遊戲不受影響。');
    })).then(value => {
      if (!alive) { value.destroy(); return; }
      renderer.current = value; setReady(true); setStatus('試作就緒，不讀寫遊戲存檔'); wake.current();
    }).catch(() => { if (alive) { setReady(false); setStatus('素材或 WebGL 載入失敗，請重試；也可直接返回遊戲。'); } });
    return () => {
      alive = false; abort.abort(); cancelAnimationFrame(raf); observer.disconnect(); document.removeEventListener('visibilitychange', visibility);
      benchmark.current = null; renderer.current?.destroy(); renderer.current = null; wake.current = () => {};
    };
  }, [retry]);

  const cast = (move: KnightAction) => {
    if (!ready || action.current || current.current.paused) return;
    action.current = { move, start: clock.current }; setBusy(true); setStatus(KNIGHT_CLIPS[move].name); wake.current();
  };
  const change = (next: Partial<RigOptions>) => {
    benchmark.current = null; setRemaining(null);
    setOptions(previous => ({ ...previous, ...next }));
  };
  const inspect = (move: KnightAction, age: number) => {
    benchmark.current = null; setRemaining(null); setInspectAction(move); setInspectAge(age);
    clock.current = age; action.current = { move, start: 0 }; setBusy(true);
    current.current = { ...current.current, paused: true }; setOptions(current.current);
    setStatus(`${KNIGHT_CLIPS[move].name} · ${age} ms · 原畫第 ${knightFrame(move, age) + 1} 格`); wake.current();
  };
  const measure = () => {
    if (!host.current || !ready || options.paused) return;
    action.current = undefined; setReport(null); setRemaining(seconds + 5);
    benchmark.current = { start: clock.current, seconds, intervals: [], cpu: [], options: { ...options }, width: host.current.clientWidth, height: host.current.clientHeight };
    setStatus('連續施放測量中，前 5 秒暖機不計入'); wake.current();
  };
  const exportReport = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `knight-rig-${report.options.mode}-${Date.now()}.json`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <main className="knight-pilot">
    <header><div><p>LIMIT SANCTUM / MOTION STUDY 02</p><h1>極限翼騎士<span>原畫與呼吸</span></h1></div><a href="./index.html">返回遊戲</a></header>
    <div className="knight-pilot-toolbar" role="group" aria-label="角色版本">
      <button aria-pressed={options.mode === 'hybrid'} onClick={() => change({ mode: 'hybrid' })}>混合版 · 原畫＋輔助骨架</button>
      <button aria-pressed={options.mode === 'frames'} onClick={() => change({ mode: 'frames' })}>對照 · 純八格</button>
      <InfoHint label="試作說明"><p>兩版共用原本八張圖與出手時間。混合版只對待機、蓄力、收招加入羽翼骨點與披風權重；揮砍、命中、受擊保留原畫，不扭轉正面圖。這是自訂 Pixi 姿勢網格，不是正式 Spine / Live2D，也不是舊 DOM 與 Pixi 的效能對照。</p></InfoHint>
    </div>
    <section className={`knight-pilot-stage ${phone ? 'is-phone' : ''}`} aria-label="試作戰場">
      <div className="knight-pilot-canvas" ref={host} />
      <div className="knight-pilot-labels"><span>我方 · 小火獸</span><span>敵方 · 極限翼騎士</span></div>
      {!ready && <div className="knight-pilot-loading" role="status">{status}<button onClick={() => { setStatus('重新預備素材'); setRetry(n => n + 1); }}>重新載入</button></div>}
    </section>
    <div className="knight-pilot-moves" role="group" aria-label="試放招式">{(Object.keys(KNIGHT_MOVES) as KnightMove[]).map(move =>
      <button key={move} disabled={!ready || busy || options.paused || remaining !== null} onClick={() => cast(move)}>{KNIGHT_MOVES[move].name}</button>)}
      <button disabled={!ready || busy || options.paused || remaining !== null} onClick={() => cast('hurt')}>受擊姿勢</button>
      <button disabled={!ready} aria-pressed={options.paused} onClick={() => change({ paused: !options.paused })}>{options.paused ? '繼續' : '暫停'}</button>
    </div>
    <details className="knight-pilot-inspect"><summary>逐格與骨架對照</summary>
      <label>檢視動作 <select value={inspectAction} disabled={!ready || remaining !== null} onChange={e => inspect(e.target.value as KnightAction, 0)}>
        {(Object.keys(KNIGHT_CLIPS) as KnightAction[]).map(move => <option value={move} key={move}>{KNIGHT_CLIPS[move].name}</option>)}
      </select></label>
      <label>檢視時間 <input type="range" min="0" max={KNIGHT_CLIPS[inspectAction].end - 1} step="1" value={inspectAge}
        disabled={!ready || remaining !== null} onChange={e => inspect(inspectAction, Number(e.target.value))} /></label>
      <output>{inspectAge} ms · 第 {knightFrame(inspectAction, inspectAge) + 1} 格</output>
      <p>拖曳後暫停在同一時刻，切換上方兩版比較。按「繼續」恢復動作。</p>
    </details>
    <div className="knight-pilot-options">
      <label><input type="checkbox" checked={options.light} onChange={e => change({ light: e.target.checked })} />局部聖光</label>
      <label><input type="checkbox" checked={options.reflection} onChange={e => change({ reflection: e.target.checked })} />地面倒影</label>
      <label><input type="checkbox" checked={options.reduced} onChange={e => change({ reduced: e.target.checked })} />減少環境動態</label>
      <button aria-pressed={phone} onClick={() => { change({}); setPhone(!phone); }}>窄螢幕預覽</button>
    </div>
    <details className="knight-pilot-measure"><summary>效能紀錄與實機比較</summary>
      <p>幀間隔 P95 <strong>{live.frameP95.toFixed(1)} ms</strong> · CPU 提交 P95 {live.cpuP95.toFixed(1)} ms · 固定貼圖估算 {live.residentTextureMiB.toFixed(1)} MiB · DPR {live.resolution.toFixed(1)}</p>
      <p>不是 GPU 耗時或總記憶體；窄螢幕預覽也不等於 iPhone 實測。持續發熱須在實機另行觀察。</p>
      <label>連續施放 <select value={seconds} disabled={remaining !== null} onChange={e => setSeconds(Number(e.target.value))}><option value={60}>60 秒</option><option value={180}>3 分鐘</option><option value={600}>10 分鐘</option></select></label>
      <button disabled={!ready || options.paused || remaining !== null} onClick={measure}>開始測量</button>
      {remaining !== null && <button onClick={() => { benchmark.current = null; setRemaining(null); setStatus('已停止測量'); }}>停止 · 剩 {remaining} 秒</button>}
      {report && <div className="knight-pilot-result"><output>{report.options.mode === 'hybrid' ? '混合原畫' : '純八格'} · {report.width} × {report.height} · 完成 {report.samples} 幀 · P50 {report.frameP50.toFixed(1)} / P95 {report.frameP95.toFixed(1)} / P99 {report.frameP99.toFixed(1)} ms · &gt;33ms {report.over33ms} 幀</output><button onClick={exportReport}>匯出 JSON</button></div>}
    </details>
    <p className="knight-pilot-status" role="status">{status}</p>
  </main>;
}
