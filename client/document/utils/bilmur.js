import config from '@automattic/calypso-config';
import isA8CForAgencies from 'calypso/lib/a8c-for-agencies/is-a8c-for-agencies';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';

// The entry points whose clients load `bilmur-spa`.
// This list is needed while the feature is being tested and rolled out in stages.
const SPA_ENTRYPOINTS = [
	'entry-main',
	'entry-dashboard-dotcom',
	'entry-dashboard-a4a',
	'entry-stepper',
	'entry-login',
	'entry-subscriptions',
];

// Manual cache-bust, to help with grabbing a new version before the weekly cycle.
// Just increment this counter whenever a new version is needed.
const manualCounter = 1;

export function isBilmurEnabled() {
	return config.isEnabled( 'bilmur-script' );
}

/**
 * Get the cache-busted URL for the bilmur script.
 */
export function getBilmurUrl() {
	const baseUrl = config( 'bilmur_url' );

	if ( ! isBilmurEnabled() || ! baseUrl ) {
		return undefined;
	}

	const oneWeek = 1000 * 60 * 60 * 24 * 7;
	return `${ config( 'bilmur_url' ) }?i=${ manualCounter }&w=${ Math.floor( Date.now() / oneWeek ) }`;
}

/**
 * The app that the document is rendered for, reported as the `calypso_app` custom property.
 * Every entry point is an app of its own, except for the main one, which is a different app
 * in each of the environments that serve it.
 * @param {string} [entrypointName] Name of the entry point the document is rendered for.
 */
export function getCalypsoApp( entrypointName = 'entry-main' ) {
	if ( entrypointName !== 'entry-main' ) {
		return entrypointName.replace( /^entry-/, '' );
	}

	if ( isJetpackCloud() ) {
		return 'jetpack-cloud';
	}

	if ( isA8CForAgencies() ) {
		return 'a8c-for-agencies';
	}

	return 'main';
}

/**
 * Whether the client loads `bilmur-spa`, which takes the place of the bilmur script.
 * @param {string} [entrypointName] Name of the entry point the document is rendered for.
 */
export function isBilmurSpaEnabled( entrypointName ) {
	return config.isEnabled( 'bilmur-spa' ) && SPA_ENTRYPOINTS.includes( entrypointName );
}
