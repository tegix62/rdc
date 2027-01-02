import {defineCliConfig} from 'sanity/cli'
import {astroVite} from './astro.mjs'

export default defineCliConfig({
  api: {
    projectId: '8337vjtf',
    dataset: 'production',
  },
  // The live Studio, unless the deploy workflow names the trial one
  // (.github/workflows/deploy-studio.yml).
  studioHost: process.env.SANITY_STUDIO_HOST || 'rumeau-design-co',
  // Pages draws with the site's own .astro files (astro.mjs).
  vite: (config) => ({...config, plugins: [...(config.plugins ?? []), astroVite()]}),
})
