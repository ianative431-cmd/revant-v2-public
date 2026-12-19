import "server-only";

export async function measureQuery<T>(query: PromiseLike<T>) {
  const start = performance.now();
  const result = await query;
  return { result, duration: performance.now() - start };
}
