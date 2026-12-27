const DEADLOCK_CODE = '40P01';

export async function retryDeadlocks(operation, {
  maxAttempts = 5,
  baseDelayMs = 250,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  onRetry = () => {},
} = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (error.code !== DEADLOCK_CODE || attempt >= maxAttempts) throw error;
      const delayMs = baseDelayMs * (2 ** (attempt - 1));
      onRetry({ attempt, nextAttempt: attempt + 1, delayMs });
      await wait(delayMs);
    }
  }
}
