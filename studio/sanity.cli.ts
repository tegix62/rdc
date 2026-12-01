import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {
    projectId: '8337vjtf',
    dataset: 'production',
  },
  // The live Studio, unless the deploy workflow names the trial one
  // (.github/workflows/deploy-studio.yml).
  studioHost: process.env.SANITY_STUDIO_HOST || 'rumeau-design-co',
})
