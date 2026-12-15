export const calls=['First Blood','Double Kill','Triple Kill','Ultra Kill','Rampage']
export const CHAIN_TIME=5
export function callout(hits:number,combo:number) {
  return hits===1?calls[0]:combo>=2?calls[Math.min(combo,5)-1]:''
}
