import {Button, Card, Flex, Stack, Text} from '@sanity/ui'
import type {ObjectInputProps} from 'sanity'
import {usePaneRouter} from 'sanity/structure'
import {PREVIEW_URL, pathFor} from './PagePreview'

/*
  A PREVIEW BUTTON AT THE TOP OF EVERY BLOG POST.

  Chris: "put a preview button somewhere so i can quickly preview blogs as i
  write." There already was a preview - a tab beside Edit - but a tab named
  "Page" is easy to never notice, and a tab means leaving the form to look.

  So, above the post:
    Preview beside   the post's Preview tab opened NEXT TO the form, so the
                     writing and the page are on screen together
    Open in a tab    the same page in a browser tab

  Both show the preview site, which reads drafts (src/lib/sanity.ts) - so an
  unpublished post shows, as of the preview's last rebuild.

  "Preview beside" is Studio's own split pane, asked for with
  duplicateCurrent and the preview view's id (structure.ts). If that is not
  available where the form happens to be rendered - Presentation's sidebar
  renders this form too - the click opens the page in a tab instead, rather
  than doing nothing.
*/
export function BlogPostPreviewBar(props: ObjectInputProps) {
  const router = usePaneRouter()
  const value = props.value as {slug?: {current?: string}} | undefined
  const target = pathFor({_type: 'blogPost', slug: value?.slug})
  const url = target ? `${PREVIEW_URL}${target.path}` : null

  const openTab = () => {
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
  }
  const openBeside = () => {
    try {
      if (typeof router?.duplicateCurrent !== 'function') throw new Error('no pane router')
      router.duplicateCurrent({params: {view: 'page-preview'}})
    } catch {
      openTab()
    }
  }

  return (
    <Stack space={5}>
      <Card padding={2} radius={2} border tone={url ? 'primary' : 'caution'}>
        <Flex align="center" gap={2} wrap="wrap">
          <Text size={1} style={{flex: 1, minWidth: '12em'}}>
            {url
              ? 'Preview shows this draft as of the preview site’s last rebuild.'
              : 'Press Generate next to Slug below, then you can preview this post.'}
          </Text>
          <Button text="Preview beside" mode="default" tone="primary" fontSize={1} padding={2} disabled={!url} onClick={openBeside} />
          <Button text="Open in a tab" mode="ghost" fontSize={1} padding={2} disabled={!url} onClick={openTab} />
        </Flex>
      </Card>
      {props.renderDefault(props)}
    </Stack>
  )
}
