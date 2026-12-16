import { useState } from 'react';
import type { SiteStarterQuestion } from '@automattic/api-core';
import type { StarterAnswers } from 'calypso/site-starters/components/starter-questions';

export type StarterCustomization = {
	siteTitle: string;
	heading: string;
	details: string;
};

export type StarterCustomizationState = {
	values: StarterCustomization;
	update: ( changes: Partial< StarterCustomization > ) => void;
	questions: SiteStarterQuestion[];
	answers: StarterAnswers;
	updateAnswer: ( id: string, value: string ) => void;
};

/**
 * What the visitor has set for their copy of a starter.
 */
export function useStarterCustomization(
	questions: SiteStarterQuestion[]
): StarterCustomizationState {
	const [ answers, setAnswers ] = useState< StarterAnswers >( {} );
	const [ values, setValues ] = useState< StarterCustomization >( {
		siteTitle: '',
		heading: '',
		details: '',
	} );

	return {
		values,
		update: ( changes ) => setValues( ( current ) => ( { ...current, ...changes } ) ),
		questions,
		answers,
		updateAnswer: ( id, value ) => setAnswers( ( current ) => ( { ...current, [ id ]: value } ) ),
	};
}

// The free-form details are left out on purpose: what a visitor writes about their business
// doesn't belong in an address, where it ends up in request logs.
const QUERY_ARGS: Record< Exclude< keyof StarterCustomization, 'details' >, string > = {
	siteTitle: 'site_title',
	heading: 'heading',
};

/**
 * The preview site's address, as the other site previews in Calypso load it: without the
 * admin bar, the free site banners, the cookie notice or the preview site's "Start with this
 * design" badge (`hide_claim`), and keeping that as it is browsed.
 */
export function getPreviewFrameUrl( previewUrl: string ): string {
	const parsed = new URL( previewUrl );
	parsed.searchParams.set( 'iframe', 'true' );
	parsed.searchParams.set( 'preview', 'true' );
	parsed.searchParams.set( 'hide_banners', 'true' );
	parsed.searchParams.set( 'theme_preview', 'true' );
	parsed.searchParams.set( 'hide_claim', 'true' );

	return parsed.toString();
}

/**
 * Adds what the visitor set to a URL, leaving out what they left empty.
 */
export function addCustomizationToUrl(
	url: string,
	values: Partial< StarterCustomization >,
	prefix = ''
): string {
	const parsed = new URL( url );

	( Object.keys( QUERY_ARGS ) as ( keyof typeof QUERY_ARGS )[] ).forEach( ( key ) => {
		const value = values[ key ]?.trim();
		if ( value ) {
			parsed.searchParams.set( prefix + QUERY_ARGS[ key ], value );
		}
	} );

	return parsed.toString();
}
