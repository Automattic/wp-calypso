import { browserLocation } from '@automattic/calypso-url';
import { addQueryArgs } from '@wordpress/url';

export function goToMigrationFlow( siteSlug, from ) {
	const flow = '/setup/site-migration';
	browserLocation.replace( siteSlug || from ? addQueryArgs( flow, { siteSlug, from } ) : flow );
}
