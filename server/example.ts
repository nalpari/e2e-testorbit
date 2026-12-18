import type { Step } from '../shared/steps.ts'

const URL_ = 'https://ko.wikipedia.org'
const SEARCH = 'input[name="search"]' // 검색 전용 페이지에서는 보이는 칸이 하나뿐이다(첫 화면은 좁은 창에서 칸이 접힌다)

let n = 0
const step = (s: Omit<Step, 'id'>): Step => ({ id: `ex${++n}`, ...s })

/** 처음 쓰는 사람이 볼 예시: 통과하는 테스트 1개, 일부러 실패하는 테스트 1개 */
export function exampleProject() {
  return {
    name: '예시: 위키백과',
    url: URL_,
    tests: [
      {
        title: '서울 문서 열기',
        url: URL_,
        steps: [
          step({ type: 'goto', title: '검색 페이지 열기', value: `${URL_}/wiki/Special:Search` }),
          step({ type: 'fill', title: '검색 칸에 서울 입력', target: SEARCH, value: '서울' }),
          step({ type: 'press', title: 'Enter 누르기', target: SEARCH, value: 'Enter' }),
          step({ type: 'expectText', title: '서울특별시가 보이는지 확인', value: '서울특별시' }),
        ],
      },
      {
        title: '없는 글자 찾기 (일부러 실패)',
        url: URL_,
        steps: [
          step({ type: 'goto', title: '위키백과 열기', value: URL_ }),
          step({ type: 'expectText', title: '없는 글자가 보이는지 확인', value: '이 글자는 없습니다' }),
        ],
      },
    ],
  }
}
