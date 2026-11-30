// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarkdownEditor } from '../../../markdown-editor';

describe('MarkdownEditor on a server', () => {
  it('can be rendered where there is no page, as an app that renders on its server does', () => {
    expect(typeof document).toBe('undefined');
    const html = renderToString(<MarkdownEditor aria-label="Body" value="# secret" />);
    expect(html).toContain('radiogroup');
    // The text is drawn in the page, by the browser.
    expect(html).not.toContain('<h1');
  });
});
