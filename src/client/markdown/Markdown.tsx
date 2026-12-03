import { Fragment, type ReactNode } from 'react'
import { parseMarkdown, type Block, type Inline } from './parse.ts'

function renderInline(nodes: Inline[]): ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text': return <Fragment key={i}>{node.text.split('\n').map((line, j) => <Fragment key={j}>{j > 0 && <br />}{line}</Fragment>)}</Fragment>
      case 'break': return <br key={i} />
      case 'code': return <code key={i}>{node.text}</code>
      case 'strong': return <strong key={i}>{renderInline(node.children)}</strong>
      case 'emphasis': return <em key={i}>{renderInline(node.children)}</em>
      case 'link': return <a key={i} href={node.href} target="_blank" rel="noopener noreferrer">{node.label}</a>
    }
  })
}

function renderBlock(block: Block, i: number): ReactNode {
  switch (block.type) {
    case 'paragraph': return <p key={i}>{renderInline(block.children)}</p>
    case 'heading': return <p key={i} className="nb-md-heading">{renderInline(block.children)}</p>
    case 'quote': return <blockquote key={i}>{renderInline(block.children)}</blockquote>
    case 'code': return <pre key={i}><code>{block.text}</code></pre>
    case 'list': {
      const items = block.items.map((item, j) => <li key={j}>{renderInline(item)}</li>)
      return block.start === null ? <ul key={i}>{items}</ul> : <ol key={i} start={block.start}>{items}</ol>
    }
  }
}

export function Markdown({ text, className }: { text: string; className: string }) {
  return <div className={`${className} nb-markdown`}>{parseMarkdown(text).map(renderBlock)}</div>
}
