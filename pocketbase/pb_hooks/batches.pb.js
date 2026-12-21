/// <reference path="../pb_data/types.d.ts" />
// 전체 실행은 프로젝트마다 한 번에 하나(설계 §7). 새 전체 실행을 만들 때 같은 프로젝트에 돌고 있는 것이 있으면 거절한다.
// 단, 그것을 돌린 사람의 실행 프로그램이 60초 넘게 소식이 없으면(PC가 꺼짐 등) 그 전체 실행을 멈춤으로 바꾸고 넘겨받는다.
// 핸들러 안에서는 바깥 변수·함수를 못 쓴다(PocketBase가 핸들러를 따로 떼어 실행한다).
onRecordCreateRequest((e) => {
  const running = $app.findRecordsByFilter('batches', 'project = {:p} && status = "running"', '', 100, 0, { p: e.record.getString('project') })
  for (const b of running) {
    const who = b.getString('requestedBy')
    let alive = false
    try {
      const runner = $app.findFirstRecordByFilter('runners', 'user = {:u}', { u: who })
      alive = new DateTime().unix() - runner.getDateTime('lastSeenAt').unix() <= 60
    } catch {
      // 실행 프로그램을 켠 적이 없으면 소식이 없는 것과 같다
    }
    if (!alive) {
      b.set('status', 'stopped')
      b.set('endedAt', new DateTime())
      $app.save(b)
      continue
    }
    let name = '다른 멤버'
    try {
      const u = $app.findRecordById('users', who)
      name = u.getString('name') || u.getString('email')
    } catch {
      // 이름을 못 읽어도 거절은 한다
    }
    throw new BadRequestError(name + ' 님이 전체 실행 중입니다.')
  }
  e.next()
}, 'batches')
