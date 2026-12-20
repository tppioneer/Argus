// Deterministic, read-only examples. Never interpret an instruction as a command.
export function summary(option: string) {
  return option === 'split'
    ? ['将为 GitHub 身份创建独立账号。', '原账号的登录方式和数据保持不变。']
    : ['会先验证现有账号的归属，再关联 GitHub 身份。', '下次登录时，两种方式都可以进入同一个账号。']
}
export function followup(input: string, option: string) {
  const split = option === 'split'
  if (/测试|用例|回归/.test(input))
    return [
      '建议覆盖三条登录路径。',
      split ? '同邮箱时创建独立账号，保留原账号。' : '验证成功后关联，验证失败时保持账号分离。',
      '用户取消授权后，应能重新发起登录。',
    ]
  if (/超时|过期/.test(input))
    return [
      '登录回调超时后应清除失效状态。',
      '重新登录时生成新的授权请求，',
      '避免复用已过期的回调参数。',
    ]
  return ['继续检查登录回调。', ...summary(option)]
}
export function guidance(input: string) {
  if (/超时|过期/.test(input)) return '已调整检查顺序，先核对回调超时后的状态清理。'
  if (/测试|回归|用例/.test(input)) return '会重点验证授权取消后重试和同邮箱身份校验。'
  if (/只读|不.*修改/.test(input)) return '会保持只读，仅分析回调与账号关联流程。'
  return '已将「' + input + '」纳入本轮登录分析。'
}
