// 내 PC 실행 프로그램. 실행: pnpm runner
// PocketBase에 로그인 → 20초마다 상태 알리기 → 내 일감을 받아 처리(단계 만들기, 테스트 실행, 전체 실행. 원인 찾기는 3-4)
import { EventSource } from 'eventsource'
import { batchJobHandler, closeOrphanBatches } from './batch.ts'
import { generateSteps } from './generate.ts'
import { startHeartbeat } from './heartbeat.ts'
import { startJobWorker } from './jobs.ts'
import { connect } from './login.ts'
import { startReceiver } from './receiver.ts'
import { closeOrphanRuns, removeOldRunDirs, runJobHandler } from './run.ts'

// Node에는 PocketBase 실시간 구독에 필요한 EventSource가 없다
;(globalThis as { EventSource?: unknown }).EventSource = EventSource

const pb = await connect().catch((e: Error) => {
  console.error(e.message)
  process.exit(1)
})
const stopHeartbeat = startHeartbeat(pb)
const closed = await closeOrphanRuns(pb)
if (closed) console.log(`지난번에 끝나지 않은 실행 기록 ${closed}개를 실패로 닫았습니다.`)
await removeOldRunDirs()
const closedBatches = await closeOrphanBatches(pb)
if (closedBatches) console.log(`지난번에 끝나지 않은 전체 실행 ${closedBatches}개를 멈춤으로 닫았습니다.`)
// Ego 안의 실행 스크립트가 진행 이벤트를 보내는 곳(127.0.0.1)
const receiver = await startReceiver()
const stopJobs = await startJobWorker(pb, {
  generate: async (job, signal) => {
    const { url, goal } = (job.input ?? {}) as { url?: string; goal?: string }
    if (!url || !goal) throw new Error('단계를 만들 주소와 설명이 없습니다.')
    return { steps: await generateSteps(url, goal, signal) }
  },
  run: runJobHandler(pb, receiver),
  batch: batchJobHandler(pb, receiver),
})
console.log(`실행 프로그램이 켜졌습니다: ${pb.authStore.record?.email}. 끄려면 Ctrl+C`)

process.once('SIGINT', async () => {
  console.log('실행 프로그램을 끕니다.')
  stopHeartbeat()
  await stopJobs()
  await receiver.stop()
  process.exit(0)
})
