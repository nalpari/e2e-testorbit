/// <reference path="../pb_data/types.d.ts" />
// 3-3단계: batches(전체 실행 한 번 = 한 줄). 같은 프로젝트 멤버는 보고, 돌린 사람만 고친다(멈추기).
// 프로젝트마다 한 번에 하나만 도는 검사는 훅(pb_hooks/batches.pb.js)이 한다. runs·jobs에는 전체 실행을 잇는 관계를 더한다.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const projects = app.findCollectionByNameOrId('projects')
  const tests = app.findCollectionByNameOrId('tests')

  const member = 'project.members.id ?= @request.auth.id'
  const batches = new Collection({
    type: 'base',
    name: 'batches',
    listRule: member,
    viewRule: member,
    createRule: "@request.body.requestedBy = @request.auth.id && @request.body.project.members.id ?= @request.auth.id && @request.body.status = 'running'",
    // 멈추기·끝남은 돌린 사람(그 사람의 화면과 실행 프로그램)만
    updateRule: 'requestedBy = @request.auth.id && @request.body.requestedBy:changed = false && @request.body.project:changed = false',
    deleteRule: null,
    fields: [
      { name: 'project', type: 'relation', required: true, collectionId: projects.id, maxSelect: 1, cascadeDelete: true },
      { name: 'requestedBy', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
      { name: 'status', type: 'select', required: true, maxSelect: 1, values: ['running', 'done', 'stopped'] },
      { name: 'testIds', type: 'json' },
      { name: 'current', type: 'relation', collectionId: tests.id, maxSelect: 1 },
      { name: 'startedAt', type: 'date' },
      { name: 'endedAt', type: 'date' },
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
  })
  app.save(batches)

  for (const name of ['runs', 'jobs']) {
    const c = app.findCollectionByNameOrId(name)
    c.fields.add(new RelationField({ name: 'batch', collectionId: batches.id, maxSelect: 1 }))
    app.save(c)
  }
}, (app) => {
  for (const name of ['runs', 'jobs']) {
    const c = app.findCollectionByNameOrId(name)
    c.fields.removeByName('batch')
    app.save(c)
  }
  app.delete(app.findCollectionByNameOrId('batches'))
})
