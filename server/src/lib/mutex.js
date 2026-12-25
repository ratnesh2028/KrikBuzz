// Serialises async work. The simulator tick and prediction admission share
// this lock so a pick can never slip in after an over's first ball is bowled.
export function createMutex() {
  let tail = Promise.resolve();
  return {
    runExclusive(task) {
      const run = tail.then(task, task);
      tail = run.catch(() => {});
      return run;
    },
  };
}
