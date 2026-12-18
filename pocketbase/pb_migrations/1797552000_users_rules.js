/// <reference path="../pb_data/types.d.ts" />

// 1단계 회원 규칙: 계정 지우기는 막고(주인 없는 프로젝트가 생기지 않게),
// 메일 서버를 쓰지 않으므로 새 기기 로그인 알림 메일은 끈다.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  users.deleteRule = null
  users.authAlert.enabled = false
  app.save(users)
}, (app) => {
  // 되돌릴 때: PocketBase 기본값으로
  const users = app.findCollectionByNameOrId('users')
  users.deleteRule = 'id = @request.auth.id'
  users.authAlert.enabled = true
  app.save(users)
})