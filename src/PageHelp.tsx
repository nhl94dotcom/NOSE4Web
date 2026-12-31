import { Fragment, useContext } from 'react'
import { GUIDE_TITLES, HELP_TITLES, type GuideSection, type HelpSection } from './contents'
import { GoToPlace } from './places'

interface Props {
  help: HelpSection[]
  guides?: GuideSection[]
}

// Under a page's title, or a team page tab's: links to what Help and the walkthroughs say about it.
export function PageHelp({ help, guides = [] }: Props) {
  const goTo = useContext(GoToPlace)
  const links = (page: string, items: [id: string, title: string][]) =>
    items.map(([id, title], i) => (
      <Fragment key={id}>
        {i > 0 && ' · '}
        <a
          href={`#${id}`}
          onClick={(e) => {
            e.preventDefault()
            goTo({ page, find: [`#${id}`] })
          }}
        >
          {title}
        </a>
      </Fragment>
    ))
  return (
    <p className="note page-help">
      <span>Help: {links('Help', help.map((id) => [`help-${id}`, HELP_TITLES[id]]))}</span>
      {guides.length > 0 && (
        <span>
          {guides.length === 1 ? 'Walkthrough' : 'Walkthroughs'}: {links('Walkthroughs', guides.map((id) => [`guide-${id}`, GUIDE_TITLES[id]]))}
        </span>
      )}
    </p>
  )
}
