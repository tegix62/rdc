/* Side-effect stylesheet imports, such as the site's fonts in sanity.config.ts */
declare module '*.css'
declare module '*.css?raw' {
  const css: string
  export default css
}
