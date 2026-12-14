import config from '@automattic/calypso-config';
import isA8CForAgencies from 'calypso/lib/a8c-for-agencies/is-a8c-for-agencies';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';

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

export function isBilmurSpaEnabled() {
	return config.isEnabled( 'bilmur-spa' );
}
