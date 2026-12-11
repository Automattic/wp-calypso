import config from '@automattic/calypso-config';
import { __, _n, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { wpcomLink } from '../utils/link';
import type { Offer, OfferSite, OfferTheme } from './types';

/** The prototype is a development-only feature. See `config/dashboard-development.json`. */
export function isOffersPrototypeEnabled() {
	return config.isEnabled( 'dashboard/offers-prototype' );
}

export interface TimeParts {
	days: number;
	hours: number;
	minutes: number;
	seconds: number;
	isExpired: boolean;
}

export function getTimeParts( millisecondsLeft: number ): TimeParts {
	const total = Math.max( 0, Math.floor( millisecondsLeft / 1000 ) );
	return {
		days: Math.floor( total / 86400 ),
		hours: Math.floor( ( total % 86400 ) / 3600 ),
		minutes: Math.floor( ( total % 3600 ) / 60 ),
		seconds: total % 60,
		isExpired: total === 0,
	};
}

/** A short, human "ends in" phrase that reads well in a sentence or a notification. */
export function formatTimeLeft( { days, hours, minutes, isExpired }: TimeParts ): string {
	if ( isExpired ) {
		return __( 'Ended' );
	}
	if ( days >= 2 ) {
		/* translators: %d is a number of days */
		return sprintf( _n( '%d day left', '%d days left', days ), days );
	}
	if ( days === 1 ) {
		/* translators: %1$d is a number of hours */
		return sprintf( __( '1 day %1$dh left' ), hours );
	}
	if ( hours >= 1 ) {
		/* translators: %1$d is hours, %2$d is minutes */
		return sprintf( __( '%1$dh %2$dm left' ), hours, minutes );
	}
	/* translators: %d is a number of minutes */
	return sprintf( __( '%dm left' ), Math.max( 1, minutes ) );
}

/** "9,840 sites got a free domain", or null for an offer with a countdown. */
export function formatClaims( offer: Offer, locale: string ): string | null {
	if ( ! offer.evergreen ) {
		return null;
	}
	return sprintf(
		/* translators: %1$s is a formatted number, %2$s says what those sites did, e.g. "sites protected" */
		__( '%1$s %2$s' ),
		new Intl.NumberFormat( locale ).format( offer.evergreen.sites ),
		offer.evergreen.what
	);
}

/** The same, for a card footer. */
export const formatClaimsShort = formatClaims;

/** The headline, naming the site when the offer is about renewing one. */
export function getOfferHeadline( offer: Offer, site?: OfferSite ): string {
	if ( offer.creative === 'renew' && site ) {
		/* translators: %s is the name of a site */
		return sprintf( __( 'Renew %s and bring it back' ), site.name );
	}
	return offer.headline;
}

export function getOfferHref( offer: Offer, siteSlug?: string ): string {
	const url = wpcomLink( siteSlug ? `${ offer.path }/${ siteSlug }` : offer.path );
	return offer.coupon ? addQueryArgs( url, { coupon: offer.coupon } ) : url;
}

/** Class names that give an element, and everything in it, an offer's colour palette. */
export function getThemeClassName( theme: OfferTheme ): string {
	return `offers-theme offers-theme--${ theme }`;
}
