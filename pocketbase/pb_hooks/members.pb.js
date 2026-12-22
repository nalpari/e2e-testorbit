/// <reference path="../pb_data/types.d.ts" />
// 프로젝트 멤버 넣기·빼기. projects 규칙으로 일반 수정은 멤버를 못 바꾸게 막아 두었고, 주인만 여기로 바꾼다.
// 핸들러 안에서는 바깥 변수·함수를 못 쓴다(PocketBase가 핸들러를 따로 떼어 실행한다). 그래서 확인 코드를 두 곳에 같이 적는다.

// 이메일로 멤버 넣기: { email } → { id: 넣은 회원 id }
routerAdd('POST', '/api/testorbit/projects/{id}/members', (e) => {
  let project
  try {
    project = $app.findRecordById('projects', e.request.pathValue('id'))
  } catch {
    throw new NotFoundError('프로젝트를 찾을 수 없습니다.')
  }
  const members = project.getStringSlice('members')
  if (!members.includes(e.auth.id)) throw new NotFoundError('프로젝트를 찾을 수 없습니다.')
  if (project.getString('owner') !== e.auth.id) throw new ForbiddenError('프로젝트 주인만 멤버를 바꿀 수 있습니다.')

  const email = String(e.requestInfo().body.email || '').trim().toLowerCase()
  let user
  try {
    user = $app.findAuthRecordByEmail('users', email)
  } catch {
    throw new NotFoundError('가입하지 않은 이메일입니다. 먼저 가입하라고 알려 주세요.')
  }
  if (!members.includes(user.id)) {
    project.set('members', [...members, user.id])
    $app.save(project)
  }
  return e.json(200, { id: user.id })
}, $apis.requireAuth('users'))

// 멤버 빼기 → {}
routerAdd('DELETE', '/api/testorbit/projects/{id}/members/{userId}', (e) => {
  let project
  try {
    project = $app.findRecordById('projects', e.request.pathValue('id'))
  } catch {
    throw new NotFoundError('프로젝트를 찾을 수 없습니다.')
  }
  const members = project.getStringSlice('members')
  if (!members.includes(e.auth.id)) throw new NotFoundError('프로젝트를 찾을 수 없습니다.')
  if (project.getString('owner') !== e.auth.id) throw new ForbiddenError('프로젝트 주인만 멤버를 바꿀 수 있습니다.')

  const userId = e.request.pathValue('userId')
  if (userId === e.auth.id) throw new BadRequestError('주인은 멤버에서 뺄 수 없습니다.')
  if (members.includes(userId)) {
    project.set('members', members.filter((m) => m !== userId))
    $app.save(project)
  }
  return e.json(200, {})
}, $apis.requireAuth('users'))
