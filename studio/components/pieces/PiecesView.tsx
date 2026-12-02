import {Button, Flex, Stack, Text, TextInput} from '@sanity/ui'
import type {ReactNode} from 'react'
import {CATEGORY_CHIPS, SORTS, type Piece} from '../../lib/pieces'
import {imageUrl, providerStill} from '../rowEditor/media'

/*
  THE PIECES GALLERY, drawn from props (Studio stage 3). Chris recognises a
  piece by sight, so pieces are a wall of thumbnails, filtered by the
  portfolio's own categories and searched by title, brand or asset type, with
  a List view for scanning names. PiecesPane supplies the data and actions;
  this only draws, which is what lets scripts/test-pieces-view.mjs check it.
*/
type Props = {
  pieces: Piece[]
  view: 'gallery' | 'list'
  category?: string
  query: string
  sort?: string
  dupes: Set<string>
  projectId: string
  dataset: string
  status?: string
  renderLink: (piece: Piece, children: ReactNode) => ReactNode
  onView: (view: 'gallery' | 'list') => void
  onCategory: (category: string | undefined) => void
  onQuery: (query: string) => void
  onSort?: (sort: string) => void
  onNew: () => void
  onFiles: (files: File[]) => void
}

const DUPE = 'Same address as another piece'

function Thumb({piece, size, projectId, dataset}: {piece: Piece; size: number | string; projectId: string; dataset: string}) {
  // The site's tile picture; for a video piece with none, its video's still
  // (YouTube/Vimeo) or first frame - as the site's grid does.
  const url = imageUrl(piece.image, projectId, dataset, 320) ?? providerStill(piece.videoUrl)
  const box = {width: size, aspectRatio: '1', display: 'grid', placeItems: 'center', background: 'var(--card-muted-bg-color, rgba(127,127,127,.12))', overflow: 'hidden'} as const
  if (!url && piece.videoSrc) {
    return (
      <span style={box}>
        <video src={`${piece.videoSrc}#t=0.1`} muted playsInline preload="metadata" style={{width: '100%', height: '100%', objectFit: 'contain', display: 'block'}} />
      </span>
    )
  }
  return url ? (
    <span style={box}>
      <img src={url} alt="" loading="lazy" style={{width: '100%', height: '100%', objectFit: 'contain', display: 'block'}} />
    </span>
  ) : (
    <span style={{...box, fontSize: 10, opacity: 0.7, textAlign: 'center'}}>No picture</span>
  )
}

export function PiecesView(p: Props) {
  const chip = (label: string, value: string | undefined) => (
    <Button
      key={label}
      mode="ghost"
      fontSize={1}
      padding={2}
      aria-pressed={p.category === value}
      style={p.category === value ? {fontWeight: 600} : undefined}
      onClick={() => p.onCategory(value)}
    >
      {label}
    </Button>
  )
  return (
    <div
      className="pieces-pane"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
        if (files.length) p.onFiles(files)
      }}
      style={{padding: 12}}
    >
      <Stack gap={3}>
        <Flex gap={2} wrap="wrap" align="center">
          <div style={{flex: '1 1 180px', minWidth: 0}}>
            <TextInput
              aria-label="Search pieces"
              placeholder="Search title, brand or asset type"
              fontSize={1}
              value={p.query}
              onChange={(e) => p.onQuery(e.currentTarget.value)}
            />
          </div>
          <Flex>
            <Button mode="ghost" fontSize={1} padding={2} aria-pressed={p.view === 'gallery'} onClick={() => p.onView('gallery')}>
              Gallery
            </Button>
            <Button mode="ghost" fontSize={1} padding={2} aria-pressed={p.view === 'list'} onClick={() => p.onView('list')}>
              List
            </Button>
          </Flex>
          <Button mode="ghost" fontSize={1} padding={2} onClick={p.onNew}>
            + New piece
          </Button>
        </Flex>
        <Flex gap={1} wrap="wrap">
          {chip('All', undefined)}
          {CATEGORY_CHIPS.map((c) => chip(c, c))}
        </Flex>
        <Flex gap={1} wrap="wrap" align="center">
          <Text size={1} muted>
            Sort
          </Text>
          {SORTS.map((o) => {
            const on = (p.sort ?? 'az') === o.value
            return (
              <Button key={o.value} mode="ghost" fontSize={1} padding={2} aria-pressed={on} style={on ? {fontWeight: 600} : undefined} onClick={() => p.onSort?.(o.value)}>
                {o.label}
              </Button>
            )
          })}
        </Flex>
        {p.status && (
          <Text size={1} muted>
            {p.status}
          </Text>
        )}
        {p.pieces.length === 0 ? (
          <Text size={1} muted>
            No pieces match. Drop pictures here to add new ones.
          </Text>
        ) : p.view === 'gallery' ? (
          <div className="pieces-grid" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 10}}>
            {p.pieces.map((piece) => (
              <div key={piece._id} style={{minWidth: 0}}>
                {p.renderLink(
                  piece,
                  <span style={{display: 'grid', gap: 4, color: 'inherit', textDecoration: 'none'}}>
                    <Thumb piece={piece} size="100%" projectId={p.projectId} dataset={p.dataset} />
                    <span style={{fontSize: 12, lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{piece.title || 'Untitled'}</span>
                    {piece.assetType && <span style={{fontSize: 10, opacity: 0.65}}>{piece.assetType}</span>}
                    {piece.slug && p.dupes.has(piece.slug) && <span style={{fontSize: 10, color: 'var(--card-badge-caution-fg-color, #9a5b00)'}}>{DUPE}</span>}
                  </span>,
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{display: 'grid'}}>
            {p.pieces.map((piece) => (
              <div key={piece._id} style={{borderBottom: '1px solid var(--card-border-color)'}}>
                {p.renderLink(
                  piece,
                  <span className="pieces-row" style={{display: 'grid', gridTemplateColumns: '28px minmax(0,1fr)', gap: 10, alignItems: 'center', padding: '6px 2px', color: 'inherit'}}>
                    <Thumb piece={piece} size={28} projectId={p.projectId} dataset={p.dataset} />
                    <span style={{minWidth: 0, display: 'grid'}}>
                      <span style={{fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{piece.title || 'Untitled'}</span>
                      <span style={{fontSize: 11, opacity: 0.65}}>
                        {[piece.category, piece.assetType].filter(Boolean).join(' · ')}
                        {piece.slug && p.dupes.has(piece.slug) ? ` · ${DUPE}` : ''}
                      </span>
                    </span>
                  </span>,
                )}
              </div>
            ))}
          </div>
        )}
      </Stack>
    </div>
  )
}
