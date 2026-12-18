/** 예전 해시 주소(#/app/...)를 새 주소(/app/...)로 바꾼다. 해시 주소가 아니면 null */
export function hashRoute(hash: string): string | null {
  return hash.startsWith('#/') && hash.length > 2 ? hash.slice(1) : null
}
