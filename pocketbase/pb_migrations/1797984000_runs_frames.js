/// <reference path="../pb_data/types.d.ts" />
// 3-2단계: runs(실행 기록)와 frames(녹화 사진 한 장 = 한 줄). 같은 프로젝트 멤버는 보고, 돌린 사람만 만들고 고치고 올린다.
// 스크린샷·녹화 사진·실패 스냅숏은 보호 파일이라 파일 토큰이 있어야 열린다. jobs에는 테스트와 실행 기록을 잇는 관계를 더한다.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const projects = app.findCollectionByNameOrId('projects')
  const tests = app.findCollectionByNameOrId('tests')

  // ── runs: 실행 한 번 = 한 줄 ──
  const member = 'project.members.id ?= @request.auth.id'
  const runs = new Collection({
    type: 'base',
    name: 'runs',
    listRule: member,
    viewRule: member,
    createRule: '@request.body.requestedBy = @request.auth.id && @request.body.project.members.id ?= @request.auth.id',
    updateRule: 'requestedBy = @request.auth.id && ' + member + ' && @request.body.requestedBy:changed = false && @request.body.project:changed = false',
    deleteRule: null,
    fields: [
      { name: 'project', type: 'relation', required: true, collectionId: projects.id, maxSelect: 1, cascadeDelete: true },
      // 테스트를 지워도 기록은 남는다(비워짐)
      { name: 'test', type: 'relation', collectionId: tests.id, maxSelect: 1 },
      { name: 'requestedBy', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
      { name: 'title', type: 'text' },
      { name: 'url', type: 'url' },
      { name: 'status', type: 'select', required: true, maxSelect: 1, values: ['running', 'passed', 'failed'] },
      { name: 'startedAt', type: 'date' },
      { name: 'durationSec', type: 'number' },
      { name: 'stepCount', type: 'number' },
      { name: 'steps', type: 'json' },
      { name: 'logs', type: 'json' },
      { name: 'failure', type: 'json' },
      { name: 'analysis', type: 'json' },
      { name: 'screenshots', type: 'file', maxSelect: 99, maxSize: 10 * 1024 * 1024, mimeTypes: ['image/png'], protected: true },
      { name: 'failureSnapshot', type: 'file', maxSelect: 1, maxSize: 10 * 1024 * 1024, mimeTypes: ['text/plain'], protected: true },
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
  })
  app.save(runs)

  // ── frames: 녹화 사진 한 장 = 한 줄 ──
  const frames = new Collection({
    type: 'base',
    name: 'frames',
    listRule: 'run.project.members.id ?= @request.auth.id',
    viewRule: 'run.project.members.id ?= @request.auth.id',
    createRule: '@request.body.run.requestedBy = @request.auth.id',
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'run', type: 'relation', required: true, collectionId: runs.id, maxSelect: 1, cascadeDelete: true },
      { name: 'atSec', type: 'number' },
      { name: 'ptr', type: 'json' },
      { name: 'image', type: 'file', maxSelect: 1, maxSize: 5 * 1024 * 1024, mimeTypes: ['image/jpeg'], protected: true },
      { name: 'created', type: 'autodate', onCreate: true },
    ],
    indexes: ['CREATE INDEX idx_frames_run ON frames (run, atSec)'],
  })
  app.save(frames)

  // ── jobs: 실행 일감이 어느 테스트를 돌려 어느 기록을 남겼는지 ──
  const jobs = app.findCollectionByNameOrId('jobs')
  jobs.fields.add(new RelationField({ name: 'test', collectionId: tests.id, maxSelect: 1 }))
  jobs.fields.add(new RelationField({ name: 'run', collectionId: runs.id, maxSelect: 1 }))
  app.save(jobs)
}, (app) => {
  const jobs = app.findCollectionByNameOrId('jobs')
  jobs.fields.removeByName('run')
  jobs.fields.removeByName('test')
  app.save(jobs)
  app.delete(app.findCollectionByNameOrId('frames'))
  app.delete(app.findCollectionByNameOrId('runs'))
})
