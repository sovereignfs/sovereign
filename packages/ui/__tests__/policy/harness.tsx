/**
 * A page of the editing components as an app would have them: React's production build, the tokens, and nothing of Storybook's.
 * `editors.policy.spec.ts` bundles it and serves it under a production content security policy.
 */
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/tokens.css';
import { CompareView } from '../../src/components/CompareView/CompareView';
import { MarkdownEditor } from '../../src/components/MarkdownEditor/MarkdownEditor';
import { MergeView } from '../../src/components/MergeView/MergeView';
import { SourceEditor } from '../../src/components/SourceEditor/SourceEditor';

const markdown = '# Title\n\nSome **bold** text and a [link](https://example.org).\n\n- one';
const mdx = "import X from './x';\n\n<X title='a'>{1 + 1}</X>";

const long = Array.from({ length: 12 }, (_, i) => `line ${i}\n`).join('');
// Much taller than any box, with a line that wraps among them.
const tall = Array.from({ length: 200 }, (_, i) =>
  i === 5 ? `line 6 ${'wraps '.repeat(60)}` : `line ${i + 1}`,
).join('\n');

const post = [
  '# A post',
  'Words with _stress_ and a [link](https://elsewhere.example/page).',
  '* [ ] a task\n* other',
  '| a   | b   |\n| --- | --- |\n| 1   | 2   |',
  '![Shown](shown.svg) ![Not given](https://tracker.example/x.png)',
  'The end.',
].join('\n\n');
const picture =
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>';

/** An editor as an app has it, with its images' bytes held by the app. */
function Post() {
  const [text, setText] = useState(`${post}\n`);
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([picture], { type: 'image/svg+xml' }));
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, []);
  const imageSrc = useCallback(
    (source: string) => (source === 'shown.svg' ? preview : null),
    [preview],
  );
  return (
    <section>
      <MarkdownEditor aria-label="Post" value={text} onChange={setText} imageSrc={imageSrc} />
      <output aria-label="The post as the app has it">{JSON.stringify(text)}</output>
    </section>
  );
}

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
      <Post />
      <MarkdownEditor
        aria-label="Kept as written"
        defaultValue={'<img src="https://tracker.example/y.png">\n\n[run](javascript:alert(1))\n'}
      />
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Harness />);
