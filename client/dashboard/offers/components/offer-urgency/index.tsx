import { _n, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useState } from 'react';
import { useIntlLocale } from '../../../app/locale';
import { formatTimeLeft, isOffersPrototypeEnabled } from '../../utils';
import type { Offer } from '../../types';
import type { TimeParts } from '../../utils';

import './style.scss';

const FACES = 5;

/**
 * PROTOTYPE: well-known public sites that run on WordPress, standing in for "sites like yours".
 * Showing a real brand next to a claim implies it uses the offer, so production must show only
 * sites that agreed to be featured, or leave the icons out. The icons come from a public favicon
 * service, so the browser requests them from that service, and any that fail to load are skipped.
 */
const EXAMPLE_SITES = [
	'techcrunch.com',
	'rollingstone.com',
	'variety.com',
	'time.com',
	'jetpack.com',
	'woocommerce.com',
];

const getFaviconUrl = ( domain: string ) =>
	`https://www.google.com/s2/favicons?domain=${ domain }&sz=64`;

/** One site icon. Takes itself out if the image fails, so there is never a broken one. */
function Face( { src }: { src: string } ) {
	const [ failed, setFailed ] = useState( false );
	if ( failed ) {
		return null;
	}
	return (
		<span className="offers-urgency__face">
			<img src={ src } alt="" onError={ () => setFailed( true ) } />
		</span>
	);
}

/** A row of icons of sites like the reader's. */
function SiteFaces() {
	if ( ! isOffersPrototypeEnabled() ) {
		return null;
	}

	return (
		<span className="offers-urgency__faces" aria-hidden="true">
			{ EXAMPLE_SITES.slice( 0, FACES ).map( ( domain ) => (
				<Face key={ domain } src={ getFaviconUrl( domain ) } />
			) ) }
		</span>
	);
}

/**
 * What makes an offer worth acting on: the time left while it ends soon, or for an always-on offer
 * how many sites are already using it, with a few of their icons. Sits on an `offers-theme`
 * surface.
 */
export function OfferUrgency( {
	offer,
	time,
	className,
}: {
	offer: Offer;
	time: TimeParts;
	size?: 'small' | 'medium';
	className?: string;
} ) {
	const locale = useIntlLocale();

	if ( ! offer.evergreen ) {
		return (
			<p className={ clsx( 'offers-urgency__ends', className ) } role="timer">
				{ formatTimeLeft( time ) }
			</p>
		);
	}

	const { sites, days, what } = offer.evergreen;

	return (
		<div className={ clsx( 'offers-urgency', className ) }>
			<SiteFaces />
			<span className="offers-urgency__proof">
				<span className="offers-urgency__number">
					{ new Intl.NumberFormat( locale ).format( sites ) }
				</span>
				<span className="offers-urgency__copy">
					<span className="offers-urgency__text">{ what }</span>
					<span className="offers-urgency__window">
						{ sprintf(
							/* translators: %d is a number of days */
							_n( 'in the last %d day', 'in the last %d days', days ),
							days
						) }
					</span>
				</span>
			</span>
		</div>
	);
}
