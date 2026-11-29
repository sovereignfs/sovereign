/**
 * A page of the editing components as an app would have them: React's production build, the tokens, and nothing of Storybook's.
 * `editors.policy.spec.ts` bundles it and serves it under a production content security policy.
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/tokens.css';
import { CompareView } from '../../src/components/CompareView/CompareView';
import { MergeView } from '../../src/components/MergeView/MergeView';
import { SourceEditor } from '../../src/components/SourceEditor/SourceEditor';

const markdown = '# Title\n\nSome **bold** text and a [link](https://example.org).\n\n- one';
const mdx = "import X from './x';\n\n<X title='a'>{1 + 1}</X>";

const long = Array.from({ length: 12 }, (_, i) => `line ${i}\n`).join('');
// Much taller than any box, with a line that wraps among them.
const tall = Array.from({ length: 200 }, (_, i) =>
  i === 5 ? `line 6 ${'wraps '.repeat(60)}` : `line ${i + 1}`,
).join('\n');

function Harness() {
  const [body, setBody] = useState(markdown);
  const [merged, setMerged] = useState('');
  return (
    <main>
      <SourceEditor aria-label="Body" value={body} onChange={setBody} rows={8} />
      <output aria-label="What the app is given">{JSON.stringify(body)}</output>
      <SourceEditor aria-label="Component text" defaultValue={mdx} language="mdx" lineNumbers />
      <SourceEditor aria-label="Long text" defaultValue={mdx} highlightLimit={3} rows={3} />
      <CompareView before={`${long}old words here`} after={`${long}new words here`} />
      <MergeView
        base="hours: nine"
        ours="hours: eight"
        theirs="hours: ten"
        onResult={(result) => setMerged(JSON.stringify(result.text))}
      />
      <output aria-label="Merged">{merged}</output>
      <SourceEditor aria-label="Tall text" defaultValue={tall} rows={8} />
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Harness />);
