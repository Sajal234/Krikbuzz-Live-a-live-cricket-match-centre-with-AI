import { createSimulatedBall } from './scoring.js';

export function startDemoSimulator(matchStore, { intervalMs = 3000, onError = console.error } = {}) {
  let stopped = false;
  const timer = setInterval(async () => {
    if (stopped) return;
    try {
      await matchStore.addBall('demo', createSimulatedBall());
    } catch (error) {
      onError('Demo simulator tick failed', error);
    }
  }, intervalMs);
  timer.unref();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
