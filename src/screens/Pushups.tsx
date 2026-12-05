import { useEffect, useRef, useState } from 'preact/hooks';
import { BONES, createCounter, loadPose, pushupXp, type Point } from '../lib/pushups';
import { addEntry } from '../lib/data';
import { useStored } from '../lib/storage';

type Stage = 'intro' | 'loading' | 'live' | 'done' | 'error';
type Pose = Awaited<ReturnType<typeof loadPose>>;

export function Pushups() {
  const [stage, setStage] = useState<Stage>('intro');
  const [count, setCount] = useState(0);
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const [speak, setSpeak] = useStored('pushupsSpeak', true);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const pose = useRef<Pose | null>(null);
  const raf = useRef(0);
  const wake = useRef<{ release(): Promise<void> } | null>(null);
  const live = useRef({ count: 0, hint: '' });

  useEffect(() => () => stop(), []);

  function say(text: string) {
    if (!speak || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }

  async function start() {
    setError('');
    setCount(0);
    live.current = { count: 0, hint: '' };
    // iPhone only allows speech that starts from a tap, so wake it up now.
    if (speak && 'speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    setStage('loading');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
    } catch {
      setError('Prime needs the camera to count. Allow camera access for Prime in your phone settings.');
      setStage('error');
      return;
    }
    try {
      pose.current ??= await loadPose();
    } catch {
      stop();
      setError('Could not load the pose model. Check your connection and try again.');
      setStage('error');
      return;
    }
    const v = video.current!;
    v.srcObject = stream.current;
    await v.play();
    try {
      wake.current = await (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null;
    } catch {
      /* screen may dim; not a problem */
    }
    setStage('live');
    loop();
  }

  function loop() {
    const counter = createCounter();
    let lastTime = -1;
    const tick = () => {
      const v = video.current;
      const c = canvas.current;
      if (!v || !c || !pose.current) return;
      if (v.currentTime !== lastTime && v.videoWidth) {
        lastTime = v.currentTime;
        const res = pose.current.detectForVideo(v, performance.now());
        const lm = (res.landmarks?.[0] as Point[] | undefined) ?? null;
        const frame = counter(lm, v.videoWidth / v.videoHeight);
        draw(c, v, lm);
        if (frame.count !== live.current.count) {
          live.current.count = frame.count;
          setCount(frame.count);
          say(String(frame.count));
        }
        if (frame.hint !== live.current.hint) {
          live.current.hint = frame.hint;
          setHint(frame.hint);
        }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }

  function draw(c: HTMLCanvasElement, v: HTMLVideoElement, lm: Point[] | null) {
    if (c.width !== v.videoWidth) {
      c.width = v.videoWidth;
      c.height = v.videoHeight;
    }
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!lm) return;
    const red = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e8372a';
    ctx.strokeStyle = red;
    ctx.fillStyle = red;
    ctx.lineWidth = 4;
    for (const [a, b] of BONES) {
      if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
      ctx.beginPath();
      ctx.moveTo(lm[a].x * c.width, lm[a].y * c.height);
      ctx.lineTo(lm[b].x * c.width, lm[b].y * c.height);
      ctx.stroke();
    }
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24]) {
      if ((lm[i].visibility ?? 1) < 0.4) continue;
      ctx.fillRect(lm[i].x * c.width - 5, lm[i].y * c.height - 5, 10, 10);
    }
  }

  function stop() {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    wake.current?.release().catch(() => {});
    wake.current = null;
  }

  function finish() {
    stop();
    const n = live.current.count;
    if (n > 0) addEntry({ kind: 'log', label: `${n} push-up${n > 1 ? 's' : ''}`, xp: pushupXp(n), skill: 'fitness' });
    setStage('done');
  }

  if (stage === 'live' || stage === 'loading') {
    return (
      <div class="overlay pushups-live">
        <div class="cam">
          <video ref={video} playsInline muted autoplay />
          <canvas ref={canvas} />
          {stage === 'loading' && <p class="cam-loading">Loading the pose model…</p>}
        </div>
        <div class="pushups-count">
          <p class="streak-num lit">{count}</p>
          <p class="muted">{stage === 'loading' ? 'One sec…' : hint}</p>
        </div>
        <div class="overlay-actions">
          <button type="button" class="btn" onClick={finish} disabled={stage === 'loading'}>
            Done
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'done') {
    const n = live.current.count;
    return (
      <>
        <section class="section">
          <p class="streak-num lit">{n}</p>
          <p class="streak-label">push-up{n === 1 ? '' : 's'}</p>
          <p class="muted">{n > 0 ? `+${pushupXp(n)} XP for Fitness.` : 'None counted this time. Check the tips below and try again.'}</p>
        </section>
        <section class="section stack">
          <button type="button" class="btn" onClick={start}>
            Another set
          </button>
          <a class="btn ghost" href="#/me">
            See your skills
          </a>
        </section>
      </>
    );
  }

  return (
    <>
      <section class="section">
        <a href="#/me" class="task-action">
          ← You
        </a>
        <h1>Push-ups</h1>
        <p class="muted">Prime counts your push-ups with the camera. The video never leaves your phone.</p>
      </section>
      <section class="section">
        <h2>Set it up</h2>
        <ol class="plain">
          <li>Put your phone on the floor, leaning against something, 1 to 2 metres to your side.</li>
          <li>Make sure your whole body fits in the picture, from the side.</li>
          <li>Start with straight arms. Every full rep counts: down until your elbows bend, then all the way up.</li>
        </ol>
        <label class="toggle">
          <input type="checkbox" checked={speak} onChange={(e) => setSpeak((e.target as HTMLInputElement).checked)} />
          <span>Count out loud</span>
        </label>
        <button type="button" class="btn big" onClick={start}>
          Start camera
        </button>
        {error && <p class="error small">{error}</p>}
      </section>
    </>
  );
}
