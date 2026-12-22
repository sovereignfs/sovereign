import { notFound } from 'next/navigation';
import { isScreenId, readState } from '../../../src/catalogue';
import { SCREENS } from '../../../src/screens';

/** A screen alone, as an app would show it: what the workbench frames, and what to open on a real phone. */
export default async function ScreenPage({
  params,
  searchParams,
}: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { screen } = await params;
  const { state } = await searchParams;
  if (!isScreenId(screen)) notFound();
  const Screen = SCREENS[screen];
  return <Screen state={readState(state)} />;
}
