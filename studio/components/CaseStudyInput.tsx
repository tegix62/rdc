import {useEffect} from 'react'
import type {ObjectInputProps} from 'sanity'
import {groupToReopen} from '../lib/formGroups'

/*
  Keeps a project or piece on a tab that exists. See lib/formGroups.ts: after
  Page Type changes, the tab Chris was on may be hidden, which would leave a
  blank form. This moves him to Page (project) or Piece (piece) instead.
*/
export function CaseStudyInput(props: ObjectInputProps) {
  const {groups, onFieldGroupSelect} = props
  const reopen = groupToReopen(groups)
  useEffect(() => {
    if (reopen) onFieldGroupSelect(reopen)
  }, [reopen, onFieldGroupSelect])
  return props.renderDefault(props)
}
