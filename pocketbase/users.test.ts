// users 권한 테스트: 임시 폴더에 PocketBase를 띄우고 마이그레이션을 적용한 뒤, 회원 A·B로 규칙을 확인한다.
// pocketbase.exe가 있어야 돈다(pnpm pb:get).
import PocketBase from 'pocketbase'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signUp, startTestPb, type TestPb } from './testServer.ts'

describe('users 규칙', () => {
  let server: TestPb
  let pbUrl: string
  let a: PocketBase
  let bId: string

  beforeAll(async () => {
    server = await startTestPb()
    pbUrl = server.url
    a = await signUp(pbUrl, 'a@test.local')
    bId = (await signUp(pbUrl, 'b@test.local')).authStore.record!.id
  }, 30_000)

  afterAll(() => server?.stop())

  it('누구나 가입하고 로그인한다', () => {
    expect(a.authStore.isValid).toBe(true)
    expect(a.authStore.record?.email).toBe('a@test.local')
  })

  it('회원 목록에는 자기 자신만 보인다', async () => {
    const list = await a.collection('users').getFullList()
    expect(list.map((u) => u.id)).toEqual([a.authStore.record!.id])
  })

  it('다른 회원은 조회도 수정도 못 한다', async () => {
    await expect(a.collection('users').getOne(bId)).rejects.toMatchObject({ status: 404 })
    await expect(a.collection('users').update(bId, { name: 'x' })).rejects.toMatchObject({ status: 404 })
  })

  it('로그인하지 않으면 회원 목록이 비어 있다', async () => {
    const res = await new PocketBase(pbUrl).collection('users').getList(1, 50)
    expect(res.totalItems).toBe(0)
  })

  it('자기 계정도 지울 수 없다', async () => {
    await expect(a.collection('users').delete(a.authStore.record!.id)).rejects.toMatchObject({ status: 403 })
  })

  it('새 기기 로그인 알림 메일을 쓰지 않는다', async () => {
    expect((await server.usersCollection()).authAlert.enabled).toBe(false)
  })

  it('비밀번호가 8자보다 짧으면 가입이 거절된다', async () => {
    await expect(
      new PocketBase(pbUrl).collection('users').create({ email: 'c@test.local', password: 'abc', passwordConfirm: 'abc' }),
    ).rejects.toMatchObject({ status: 400 })
  })
})
