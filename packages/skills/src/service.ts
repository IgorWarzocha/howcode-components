import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type { PiSkillsService } from './contracts.js'
import { createSkillsCatalog } from './service/catalog.js'
import { listConfiguredPiSkills } from './service/configured-skills.js'
import { createSkillMutations } from './service/mutations.js'
import { createSkillsPaths, type SkillsPathsHost } from './service/paths.js'

export function createSkillsService(host: SkillsPathsHost) {
  const work = createServiceWork('Skills')
  const paths = createSkillsPaths(host)
  const catalog = createSkillsCatalog()
  const mutations = createSkillMutations(paths)
  const service: PiSkillsService = {
    searchPiSkills: (request) => work.run(() => catalog.searchPiSkills(request)),
    listConfiguredPiSkills: (request) => work.run(() => listConfiguredPiSkills(paths, request)),
    installPiSkill: (request) => work.run(() => mutations.installPiSkill(request)),
    removePiSkill: (request) => work.run(() => mutations.removePiSkill(request)),
  }
  return {
    service,
    async dispose() {
      await work.stop()
      await catalog.disposeSkillsCatalog()
    },
  }
}
