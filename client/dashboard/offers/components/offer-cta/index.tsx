import { Icon, arrowRight } from '@wordpress/icons';
import clsx from 'clsx';
import { getOfferHref } from '../../utils';
import type { Offer } from '../../types';

import './style.scss';

/**
 * The offer's call to action. A link, not a button, because it leaves the dashboard for the plans
 * page, and it opens in a new tab so the prototype keeps its place. Wear the offer's palette by
 * sitting inside an `offers-theme` wrapper.
 */
export function OfferCta( {
	offer,
	size = 'medium',
	variant = 'accent',
	siteSlug,
	onClick,
	className,
}: {
	offer: Offer;
	size?: 'medium' | 'large';
	/** `accent` for dark offer surfaces, `solid` for light cards. */
	variant?: 'accent' | 'solid';
	/** Sends the person to this site's own checkout. */
	siteSlug?: string;
	onClick?: () => void;
	className?: string;
} ) {
	return (
		<a
			className={ clsx(
				'offers-cta',
				`offers-cta--${ size }`,
				`offers-cta--${ variant }`,
				className
			) }
			href={ getOfferHref( offer, siteSlug ) }
			target="_blank"
			rel="noopener noreferrer"
			onClick={ onClick }
		>
			<span>{ offer.ctaLabel }</span>
			<Icon icon={ arrowRight } size={ 22 } />
		</a>
	);
}
