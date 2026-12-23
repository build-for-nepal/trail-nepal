/**
 * What a failed read of a shared trip means. Only "not found" (which the
 * server also answers for a stopped link) means the link is broken; anything
 * else may work if tried again.
 */
export function failedShareStatus(httpStatus: number): 'unavailable' | 'error' {
  return httpStatus === 404 ? 'unavailable' : 'error';
}
