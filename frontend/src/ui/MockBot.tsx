import { useState } from 'react'
import { botFixture, scenes, sampleProject } from '../mock/botV5.js'
import { ProjectBots } from './ProjectBots.js'
import { BotPort } from './BotPort.js'
import { LiveDecisionCard, type Choice } from './LiveDecision.js'
import { Dropdown } from './Dropdown.js'
import { Dialog } from './Controls.js'

export function MockBot() {
  const [scene, pick] = useState(2)
  return (
    <div className="mock-v5">
      <div className="mock-scenarios">
        模拟体验
        <Dropdown
          label="V5 场景"
          heading="界面与交互样例"
          value={String(scene)}
          busy={false}
          placement="floating"
          options={scenes.map((title, i) => ({
            label: String(i + 1).padStart(2, '0') + ' ' + title,
            value: String(i + 1),
          }))}
          select={(s) => pick(Number(s))}
        />
        <button onClick={() => pick((scene % 25) + 1)}>下一场景</button>
      </div>
      <Sample key={scene} scene={scene} />
    </div>
  )
}
function Sample({ scene }: { scene: number }) {
  const [fixture] = useState(() => botFixture(scene))
  const [info, show] = useState('')
  const [choice, select] = useState<Choice>({})
  const [waiting, ask] = useState(scene === 12 || scene === 13)
  return (
    <BotPort.Provider value={fixture.call}>
      <ProjectBots
        visible
        displayName="本地用户"
        navigate={() => {}}
        initial="orbit"
        projects={[sampleProject]}
        programs={['sample-codex']}
        sessions={fixture.sessions}
        space={() => show('回收空间请在真实项目中操作。')}
        folder={() => show('体验环境仅使用样例项目。')}
        pick={(_, s) => show('模拟子会话 · ' + s)}
        rules={waiting ? [fixture.question] : []}
        renderDecision={(d, later) => (
          <LiveDecisionCard
            d={d}
            value={{ rule: choice }}
            edit={(_, c) => select(c)}
            busy={false}
            later={later}
            submit={() => ask(false)}
          />
        )}
      />
      {info && (
        <Dialog title="模拟体验" close={() => show('')}>
          {info}
        </Dialog>
      )}
    </BotPort.Provider>
  )
}
