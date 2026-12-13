// Performance logging utility for debugging

const ENABLE_PERF_LOGGING = import.meta.env.DEV;

export function logRender(componentName: string) {
  if (!ENABLE_PERF_LOGGING) return;
  console.log(`[RENDER] ${componentName} at ${performance.now().toFixed(2)}ms`);
}

export function logRenderWithProps(componentName: string, props: Record<string, unknown>) {
  if (!ENABLE_PERF_LOGGING) return;
  console.log(`[RENDER] ${componentName}`, {
    time: performance.now().toFixed(2),
    props: Object.keys(props),
  });
}

// Track render counts
const renderCounts: Record<string, number> = {};

export function trackRenderCount(componentName: string) {
  if (!ENABLE_PERF_LOGGING) return;
  renderCounts[componentName] = (renderCounts[componentName] || 0) + 1;
  console.log(`[RENDER COUNT] ${componentName}: ${renderCounts[componentName]}`);
}

// Log expensive operations
export function timeOperation<T>(name: string, fn: () => T): T {
  if (!ENABLE_PERF_LOGGING) return fn();

  const start = performance.now();
  const result = fn();
  const duration = performance.now() - start;

  if (duration > 5) {
    console.warn(`[SLOW OPERATION] ${name} took ${duration.toFixed(2)}ms`);
  }

  return result;
}

// Check for layout thrashing
let lastScrollTime = 0;
export function logScroll() {
  const now = performance.now();
  const delta = now - lastScrollTime;
  lastScrollTime = now;

  if (delta < 16) { // Less than one frame
    console.warn(`[SCROLL] Rapid scroll event, delta: ${delta.toFixed(2)}ms`);
  }
}

// Print render summary
export function printRenderSummary() {
  console.table(renderCounts);
}

// Expose to window for debugging
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).perfSummary = printRenderSummary;
  (window as unknown as Record<string, unknown>).renderCounts = renderCounts;
}
