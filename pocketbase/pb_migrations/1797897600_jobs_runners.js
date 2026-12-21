/// <reference path="../pb_data/types.d.ts" />
// 3-1단계: jobs(웹 화면이 넣고 내 PC 실행 프로그램이 꺼내 가는 일감)와 runners(내 실행 프로그램 상태).
// 둘 다 본인만 본다. 같은 프로젝트 멤버여도 남의 일감과 실행 프로그램은 보이지 않는다.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const projects = app.findCollectionByNameOrId('projects')

  // ── jobs: 일감 한 개 = 한 줄 ──
  const mine = 'requestedBy = @request.auth.id'
  const jobs = new Collection({
    type: 'base',
    name: 'jobs',
    listRule: mine,
    viewRule: mine,
    // 내 이름으로, 내가 멤버인 프로젝트에, '기다림' 상태로만 넣는다
    createRule: "@request.body.requestedBy = @request.auth.id && @request.body.project.members.id ?= @request.auth.id && @request.body.status = 'queued'",
    // 상태·결과는 고치지만 누가·어느 프로젝트·무슨 일인지는 못 바꾼다
    updateRule: mine + ' && @request.body.requestedBy:changed = false && @request.body.project:changed = false && @request.body.kind:changed = false',
    deleteRule: null, // 지우기 없음
    fields: [
      { name: 'kind', type: 'select', required: true, maxSelect: 1, values: ['generate', 'run', 'batch', 'analyze'] },
      { name: 'project', type: 'relation', required: true, collectionId: projects.id, maxSelect: 1, cascadeDelete: true },
      { name: 'requestedBy', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
      { name: 'status', type: 'select', required: true, maxSelect: 1, values: ['queued', 'working', 'done', 'failed', 'cancelled'] },
      { name: 'input', type: 'json' },
      { name: 'output', type: 'json' },
      { name: 'error', type: 'text' },
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
  })
  app.save(jobs)

  // ── runners: 실행 프로그램 하나 = 한 줄(한 사람에 하나) ──
  const me = 'user = @request.auth.id'
  const runners = new Collection({
    type: 'base',
    name: 'runners',
    listRule: me,
    viewRule: me,
    createRule: '@request.body.user = @request.auth.id',
    updateRule: me + ' && @request.body.user:changed = false',
    deleteRule: null,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
      { name: 'lastSeenAt', type: 'date' },
      // 도구 버전 글자. 빈 글자면 설치되어 있지 않음
      { name: 'ego', type: 'text' },
      { name: 'claude', type: 'text' },
      { name: 'git', type: 'text' },
      { name: 'claudeMode', type: 'select', maxSelect: 1, values: ['login', 'apiKey'] },
      { name: 'version', type: 'text' },
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_runners_user ON runners (user)'],
  })
  app.save(runners)
}, (app) => {
  app.delete(app.findCollectionByNameOrId('runners'))
  app.delete(app.findCollectionByNameOrId('jobs'))
})
