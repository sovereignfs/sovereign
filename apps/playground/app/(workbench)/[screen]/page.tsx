import { notFound } from 'next/navigation';
import { isScreenId } from '../../../src/catalogue';

/** Whether there is such a screen. The layout shows it, with the state and the width it reads from the address. */
export default async function WorkbenchPage({ params }: { params: Promise<{ screen: string }> }) {
  if (!isScreenId((await params).screen)) notFound();
  return null;
}
