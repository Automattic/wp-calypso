import clsx from 'clsx';
import type { ReactNode } from 'react';

import './style.scss';

/** The small label above an offer's headline. Sits on an `offers-theme` surface. */
export function OfferPill( { children, className }: { children: ReactNode; className?: string } ) {
	return <span className={ clsx( 'offers-pill', className ) }>{ children }</span>;
}
