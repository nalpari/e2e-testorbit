// 2단계: 프로젝트와 테스트 컬렉션, 그리고 같은 프로젝트 멤버끼리만 서로 보게 하는 users 규칙
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')

  // ── projects: 프로젝트 한 개 = 한 줄 ──
  const member = 'members.id ?= @request.auth.id' // 내가 이 프로젝트의 멤버인가
  const projects = new Collection({
    type: 'base',
    name: 'projects',
    listRule: member,
    viewRule: member,
    // 로그인했고, 주인은 나 자신이고, 멤버는 나 하나로 시작
    createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id && @request.body.members:length = 1 && @request.body.members.id ?= @request.auth.id",
    // 멤버면 고칠 수 있지만, 주인·멤버 목록은 못 바꾸고, 공통 시작 단계를 바꾸면 고친 사람이 나여야 함
    updateRule: member + ' && @request.body.owner:changed = false && @request.body.members:changed = false && (@request.body.setupSteps:changed = false || @request.body.setupUpdatedBy = @request.auth.id)',
    deleteRule: 'owner = @request.auth.id', // 주인만 지움
    fields: [
      { name: 'name', type: 'text', required: true, max: 100 },
      { name: 'url', type: 'url', required: true },
      { name: 'owner', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
      { name: 'members', type: 'relation', required: true, collectionId: users.id, maxSelect: 999 },
      { name: 'sourceRepo', type: 'text' },
      { name: 'sourceBranch', type: 'text' },
      { name: 'setupSteps', type: 'json' },
      { name: 'setupUpdatedBy', type: 'relation', collectionId: users.id, maxSelect: 1 },
      { name: 'setupUpdatedAt', type: 'date' },
      { name: 'testOrder', type: 'json' },
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
  })
  app.save(projects)

  // ── tests: 테스트 한 개 = 한 줄 ──
  const projectMember = 'project.members.id ?= @request.auth.id' // 이 테스트가 든 프로젝트의 멤버인가
  const tests = new Collection({
    type: 'base',
    name: 'tests',
    listRule: projectMember,
    viewRule: projectMember,
    // 그 프로젝트 멤버이고, 만든 사람·고친 사람이 나 자신
    createRule: '@request.body.project.members.id ?= @request.auth.id && @request.body.createdBy = @request.auth.id && @request.body.updatedBy = @request.auth.id',
    // 멤버이고, 고친 사람은 반드시 나 자신, 프로젝트·만든 사람은 못 바꿈
    updateRule: projectMember + ' && @request.body.updatedBy = @request.auth.id && @request.body.project:changed = false && @request.body.createdBy:changed = false',
    deleteRule: projectMember,
    fields: [
      { name: 'project', type: 'relation', required: true, collectionId: projects.id, maxSelect: 1, cascadeDelete: true },
      { name: 'title', type: 'text', required: true, max: 200 },
      { name: 'url', type: 'url', required: true },
      { name: 'steps', type: 'json', required: true },
      { name: 'createdBy', type: 'relation', collectionId: users.id, maxSelect: 1 },
      { name: 'updatedBy', type: 'relation', collectionId: users.id, maxSelect: 1 },
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
  })
  app.save(tests)

  // ── users: 나 자신, 그리고 나와 같은 프로젝트에 있는 사람만 보임 ──
  users.listRule = "@request.auth.id != '' && (id = @request.auth.id || projects_via_members.members.id ?= @request.auth.id)"
  users.viewRule = users.listRule
  app.save(users)

  // 이미 가입한 회원도 멤버 목록에 이메일이 보이게
  for (const u of app.findAllRecords('users')) {
    u.set('emailVisibility', true)
    app.save(u)
  }
}, (app) => {
  // 되돌리기: users 규칙을 먼저 되돌린 뒤(projects를 가리키고 있어서) 컬렉션을 지운다
  const users = app.findCollectionByNameOrId('users')
  users.listRule = 'id = @request.auth.id'
  users.viewRule = 'id = @request.auth.id'
  app.save(users)
  app.delete(app.findCollectionByNameOrId('tests'))
  app.delete(app.findCollectionByNameOrId('projects'))
})
