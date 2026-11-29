/**
 * A page of the editing components as an app would have them: React's production build, the tokens, and nothing of Storybook's.
 * `editors.policy.spec.ts` bundles it and serves it under a production content security policy.
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/tokens.css';
import { SourceEditor } from '../../src/components/SourceEditor/SourceEditor';

const markdown = '# Title\n\nSome **bold** text and a [link](https://example.org).\n\n- one';
const mdx = "import X from './x';\n\n<X title='a'>{1 + 1}</X>";

function Harness() {
  const [body, setBody] = useState(markdown);
  return (
    <main>
      <SourceEditor aria-label="Body" value={body} onChange={setBody} rows={8} />
      <output aria-label="What the app is given">{JSON.stringify(body)}</output>
      <SourceEditor aria-label="Component text" defaultValue={mdx} language="mdx" lineNumbers />
      <SourceEditor aria-label="Long text" defaultValue={mdx} highlightLimit={3} rows={3} />
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Harness />);
