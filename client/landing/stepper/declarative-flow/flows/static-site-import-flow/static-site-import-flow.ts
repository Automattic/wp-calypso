import { browserLocation } from '@automattic/calypso-url';
import { getLocaleFromPath } from '@automattic/i18n-utils';
import { SITE_MIGRATION_FLOW, STATIC_SITE_IMPORT_FLOW } from '@automattic/onboarding';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { withLocale } from '../../helpers/with-locale';
import { canUseStaticSiteImport } from '../../migration/static-import';
import type { FlowV2 } from 'calypso/landing/stepper/declarative-flow/internals/types';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

/**
 * Static sources move through `site-migration` now. Links to this flow, including checkout returns
 * from before it moved, start at identify with what they carry, which opens the confirmation. Their
 * platform came from site-migration's own lookup, so a static one is handed over as importable.
 */
function initialize() {
	const { pathname, search } = window.location;
	const locale = getLocaleFromPath( pathname ) ?? '';
	const query = new URLSearchParams( search );
	query.set( 'start', 'true' );
	// A site-migration session that handed the source here already checked its arrival.
	query.delete( 'sessionId' );
	if (
		canUseStaticSiteImport(
			query.get( 'platform' ) as ImporterPlatform | null,
			query.get( 'from' )
		)
	) {
		query.set( 'staticSiteImportable', 'true' );
	}
	browserLocation.replace(
		`${ withLocale(
			`/setup/${ SITE_MIGRATION_FLOW }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
			locale
		) }?${ query }`
	);
	return false as const;
}

const staticSiteImport: FlowV2< typeof initialize > = {
	name: STATIC_SITE_IMPORT_FLOW,
	isSignupFlow: false,
	initialize,
	useStepNavigation: () => ( { submit: () => {} } ),
};

export default staticSiteImport;
