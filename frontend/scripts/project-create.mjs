export async function startSession(page) {
  const active = page.locator('aside .rail-group[data-context=true] .project-row')
  const project = (await active.count()) ? active : page.locator('aside .project-row').first()
  await project.hover()
  await project.locator('.project-create').click()
}
