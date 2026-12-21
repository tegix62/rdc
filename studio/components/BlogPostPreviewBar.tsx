import {Button, Flex, Stack, Text} from '@sanity/ui'
import {useFormValue} from 'sanity'
import type {ObjectInputProps} from 'sanity'
import {useRouter} from 'sanity/router'
import {PREVIEW_URL, pathFor} from './PagePreview'

/*
  ONE "OPEN PREVIEW" BUTTON AT THE TOP OF A POST.

  Chris: "put a preview button somewhere so i can quickly preview blogs as i
  write." It used to offer "Preview beside" as well, which docked the Preview
  view next to the form; that view went in Studio stage 1 (DEAD.md). Opening
  the preview site in a tab is what stays.

  Beside it, Open layout: the post on its layout (the Pages tool, tools/pages/PostCanvas.tsx).

  The preview site reads drafts, so an unpublished post shows - as of the
  preview's last rebuild.
*/
export function BlogPostPreviewBar(props: ObjectInputProps) {
  const value = props.value as {slug?: {current?: string}} | undefined
  const target = pathFor({_type: 'blogPost', slug: value?.slug})
  const url = target ? `${PREVIEW_URL}${target.path}` : null
  /* The post on its layout is the Pages tool's job: this opens the post there. */
  const router = useRouter()
  const id = String(useFormValue(['_id']) ?? '').replace(/^drafts\./, '')

  return (
    <Stack gap={4}>
      <Flex align="center" justify="flex-end" gap={2} wrap="wrap">
        <Button text="Open layout" mode="ghost" fontSize={1} padding={2} disabled={!id} onClick={() => router.navigateUrl({path: `/pages/${id}`})} />
        {!url && (
          <Text size={1} muted>
            Add an address under Details first
          </Text>
        )}
        {url ? (
          <Button as="a" href={url} target="_blank" rel="noopener noreferrer" text="Open preview ↗" mode="ghost" fontSize={1} padding={2} />
        ) : (
          <Button text="Open preview ↗" mode="ghost" fontSize={1} padding={2} disabled />
        )}
      </Flex>
      {props.renderDefault(props)}
    </Stack>
  )
}
