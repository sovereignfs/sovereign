import type { ElementType } from 'react';
import { Icon, type IconName } from './Icon.js';

export interface PlaceLink {
  readonly name: string;
  readonly icon: IconName;
  readonly href: string;
  /** `page` is the place itself, `true` a page within it. */
  readonly current?: 'page' | true;
}
export type AddTo = { readonly name: string } & (
  { readonly href: string } | { readonly onPress: () => void }
);

/**
 * The places of an app, and adding from anywhere: within reach of a thumb on a phone, side by side where there is room. On a phone it lies over the end of the
 * page, so a page with it leaves room (`k-above-places`).
 */
export function Places({
  label,
  places,
  add,
  link: Link = 'a',
}: {
  label: string;
  places: readonly PlaceLink[];
  add: AddTo;
  /** What a link is made with, for an app whose router has its own. It is given `href`, `className` and `aria-current`. */
  link?: ElementType;
}) {
  const inside = (
    <>
      <Icon name="plus" />
      {add.name}
    </>
  );
  return (
    <div className="k-places">
      <div>
        <nav aria-label={label}>
          {places.map(({ name, icon, href, current }) => (
            <Link key={href} href={href} aria-current={current}>
              <Icon name={icon} />
              {name}
            </Link>
          ))}
        </nav>
        {'href' in add ? (
          <Link href={add.href} className="k-button" data-kind="main">
            {inside}
          </Link>
        ) : (
          <button type="button" className="k-button" data-kind="main" onClick={add.onPress}>
            {inside}
          </button>
        )}
      </div>
    </div>
  );
}
