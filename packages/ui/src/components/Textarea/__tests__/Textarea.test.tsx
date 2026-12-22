// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Textarea } from '../Textarea';

afterEach(cleanup);

describe('Textarea', () => {
  it('renders and forwards native props', () => {
    render(<Textarea placeholder="Bio" defaultValue="Hello" />);
    const textarea = screen.getByPlaceholderText('Bio') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Hello');
  });

  it('defaults to 4 rows', () => {
    render(<Textarea aria-label="field" />);
    expect((screen.getByLabelText('field') as HTMLTextAreaElement).rows).toBe(4);
  });

  it('honours an explicit rows value', () => {
    render(<Textarea aria-label="field" rows={8} />);
    expect((screen.getByLabelText('field') as HTMLTextAreaElement).rows).toBe(8);
  });

  it('is disabled when the disabled prop is set', () => {
    render(<Textarea aria-label="field" disabled />);
    expect((screen.getByLabelText('field') as HTMLTextAreaElement).disabled).toBe(true);
  });

  it('does not apply the auto-grow class by default', () => {
    render(<Textarea aria-label="field" />);
    expect(screen.getByLabelText('field').className).not.toMatch(/textareaAutoGrow/);
  });

  it('applies the auto-grow class and sizes height to scrollHeight when autoGrow is set', () => {
    // jsdom has no real layout engine — scrollHeight is always 0, so it must
    // be stubbed on the prototype before mount (same pattern as
    // MessageScroller's own tests) for useLayoutEffect's synchronous
    // on-mount measurement to read anything meaningful. This only proves the
    // effect reads scrollHeight and writes it back as `style.height`, not
    // that real pixel math is correct.
    const scrollHeightSpy = vi
      .spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get')
      .mockReturnValue(88);
    render(<Textarea aria-label="field" autoGrow defaultValue="hello" />);
    const el = screen.getByLabelText('field') as HTMLTextAreaElement;
    expect(el.className).toMatch(/textareaAutoGrow/);
    expect(el.style.height).toBe('88px');
    scrollHeightSpy.mockRestore();
  });
});

// jsdom has neither layout nor ResizeObserver: this stand-in lets a test report a new width for the
// field, as a browser does when the layout around it changes, and see what the field does then.
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly callback: ResizeObserverCallback;
  observed: Element[] = [];
  disconnected = false;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }

  observe(el: Element) {
    this.observed.push(el);
  }

  unobserve(el: Element) {
    this.observed = this.observed.filter((observed) => observed !== el);
  }

  disconnect() {
    this.disconnected = true;
    this.observed = [];
  }
}

function reportWidth(el: Element, width: number) {
  for (const observer of FakeResizeObserver.instances) {
    if (!observer.observed.includes(el)) continue;
    const entry = {
      target: el,
      contentRect: { width, height: 0 },
    } as unknown as ResizeObserverEntry;
    observer.callback([entry], observer as unknown as ResizeObserver);
  }
}

describe('Textarea autoGrow, when its width changes', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  });
  afterEach(() => {
    FakeResizeObserver.instances = [];
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function stubScrollHeight(px: number) {
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(px);
  }

  it('fits its height to the text again at the new width', () => {
    // A one-line title first laid out in a sliver of its width wraps a word to a line: tall.
    stubScrollHeight(256);
    render(<Textarea aria-label="title" autoGrow rows={1} defaultValue="A title" />);
    const el = screen.getByLabelText('title') as HTMLTextAreaElement;
    expect(el.style.height).toBe('256px');

    // The layout settles and the field is as wide as the page: the same text is one line.
    stubScrollHeight(48);
    reportWidth(el, 600);
    expect(el.style.height).toBe('48px');

    // Narrower again (a rotated phone): two lines.
    stubScrollHeight(96);
    reportWidth(el, 320);
    expect(el.style.height).toBe('96px');
  });

  it('does not measure again when only its height changed', () => {
    stubScrollHeight(88);
    render(<Textarea aria-label="field" autoGrow defaultValue="hello" />);
    const el = screen.getByLabelText('field') as HTMLTextAreaElement;
    stubScrollHeight(48);
    reportWidth(el, 600);
    expect(el.style.height).toBe('48px');

    // Setting the height is itself a resize the observer reports, at the same width.
    stubScrollHeight(70);
    reportWidth(el, 600);
    expect(el.style.height).toBe('48px');
  });

  it('stops observing the field when it is unmounted', () => {
    const { unmount } = render(<Textarea aria-label="field" autoGrow />);
    expect(FakeResizeObserver.instances).toHaveLength(1);
    unmount();
    expect(FakeResizeObserver.instances[0]?.disconnected).toBe(true);
  });

  it('observes nothing when autoGrow is off', () => {
    render(<Textarea aria-label="field" />);
    expect(FakeResizeObserver.instances).toHaveLength(0);
  });

  it('still fits its height where there is no ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    stubScrollHeight(88);
    render(<Textarea aria-label="field" autoGrow defaultValue="hello" />);
    expect((screen.getByLabelText('field') as HTMLTextAreaElement).style.height).toBe('88px');
  });

  it('has no box of its own when it is the whole of an area', () => {
    render(<Textarea bare aria-label="Page" />);
    const field = screen.getByRole('textbox', { name: 'Page' });
    expect(field.className).toContain('bare');
    expect(field.hasAttribute('bare')).toBe(false);
  });
});
