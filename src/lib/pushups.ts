// Push-up counting from pose landmarks (MediaPipe Pose: 33 points, normalized 0-1).
// Everything runs on the device; no video leaves the phone.

export type Point = { x: number; y: number; visibility?: number };

// MediaPipe pose landmark indexes
const L = { shoulder: 11, elbow: 13, wrist: 15, hip: 23 };
const R = { shoulder: 12, elbow: 14, wrist: 16, hip: 24 };

// Lines for the skeleton overlay: arms, shoulders, torso, legs.
export const BONES: [number, number][] = [
  [11, 13], [13, 15], [12, 14], [14, 16], [11, 12],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

const DOWN_ANGLE = 100; // elbow bent at least this much = bottom of the rep
const UP_ANGLE = 150; // elbow straight again = top of the rep
const MIN_VISIBLE = 0.5;

function angle(a: Point, b: Point, c: Point, aspect: number) {
  // aspect: width/height of the video, so angles aren't squashed by normalized coordinates
  const ab = { x: (a.x - b.x) * aspect, y: a.y - b.y };
  const cb = { x: (c.x - b.x) * aspect, y: c.y - b.y };
  const dot = ab.x * cb.x + ab.y * cb.y;
  const mag = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y);
  if (!mag) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

export type Frame = {
  count: number;
  phase: 'up' | 'down' | 'none';
  elbow: number | null; // smoothed elbow angle
  hint: string; // what to tell the user right now
};

/** Feed it one pose per video frame; it counts full reps (straight, bent, straight again). */
export function createCounter() {
  let count = 0;
  let phase: 'up' | 'down' | 'none' = 'none';
  let smooth: number | null = null;

  return function update(lm: Point[] | null, aspect: number): Frame {
    if (!lm || lm.length < 25) {
      smooth = null;
      return { count, phase, elbow: null, hint: 'Get your whole body in view.' };
    }

    // Use the arm the camera sees best.
    const vis = (s: typeof L) => Math.min(lm[s.shoulder].visibility ?? 1, lm[s.elbow].visibility ?? 1, lm[s.wrist].visibility ?? 1);
    const side = vis(L) >= vis(R) ? L : R;
    if (vis(side) < MIN_VISIBLE) return { count, phase, elbow: smooth, hint: 'Turn sideways so the camera sees your arm.' };

    // Only count in a push-up position: shoulders and hips roughly level, not standing up.
    const sh = lm[side.shoulder];
    const hip = lm[side.hip];
    const dx = Math.abs(sh.x - hip.x) * aspect;
    const dy = Math.abs(sh.y - hip.y);
    if (dy > dx) return { count, phase, elbow: smooth, hint: 'Get into push-up position.' };

    const raw = angle(sh, lm[side.elbow], lm[side.wrist], aspect);
    smooth = smooth === null ? raw : smooth * 0.6 + raw * 0.4;

    if (phase === 'none' && smooth > UP_ANGLE) phase = 'up';
    else if (phase === 'up' && smooth < DOWN_ANGLE) phase = 'down';
    else if (phase === 'down' && smooth > UP_ANGLE) {
      phase = 'up';
      count++;
    }

    const hint =
      phase === 'none' ? 'Straighten your arms to start.' : phase === 'up' ? 'Go down.' : 'Push up.';
    return { count, phase, elbow: Math.round(smooth), hint };
  };
}

/** XP for a set: 1 per push-up, at least 5, at most 60. */
export function pushupXp(count: number) {
  return Math.max(5, Math.min(60, count));
}

const VERSION = '1.3.0';
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

/** Load the pose model. Tries the GPU first, falls back to the CPU (some iPhones). */
export async function loadPose() {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(WASM);
  const make = (delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
  try {
    return await make('GPU');
  } catch {
    return await make('CPU');
  }
}
