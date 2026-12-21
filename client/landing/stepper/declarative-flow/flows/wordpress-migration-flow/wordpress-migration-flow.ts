import { browserLocation } from '@automattic/calypso-url';
import { useLocale } from '@automattic/i18n-utils';
import { SITE_MIGRATION_FLOW, WORDPRESS_MIGRATION_FLOW } from '@automattic/onboarding';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useSiteData } from 'calypso/landing/stepper/hooks/use-site-data';
import { stepsWithRequiredLogin } from 'calypso/landing/stepper/utils/steps-with-required-login';
import { addQueryArgs } from 'calypso/lib/url';
import { withLocale } from '../../helpers/with-locale';
import type {
	FlowV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';

function initialize() {
	return stepsWithRequiredLogin( [ STEPS.WORDPRESS_MIGRATION ] );
}

/**
 * A WordPress migration that site-migration configured, followed from connecting the source to the copy landing. It
 * needs only the site, so prepare and the plugin, once it connects, can both send people here. Whether they may follow
 * it is the step's call, from whether it can read the migration.
 */
const wordPressMigrationFlow: FlowV2< typeof initialize > = {
	name: WORDPRESS_MIGRATION_FLOW,
	isSignupFlow: false,
	__experimentalUseBuiltinAuth: true,
	initialize,

	useStepNavigation() {
		const query = useQuery();
		const locale = useLocale();
		// Its slug once the site has loaded, which it has by the time the step leaves; its ID otherwise.
		const { siteId, siteSlug, siteSlugOrId } = useSiteData();
		const identifyUrl = ( args: Record< string, string | number | undefined > ) =>
			addQueryArgs(
				args,
				withLocale(
					`/setup/${ SITE_MIGRATION_FLOW }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
					locale
				)
			);
		const dashboardUrl = ( path: string, args?: Record< string, string > ) =>
			addQueryArgs(
				{ ref: query.get( 'ref' ) || SITE_MIGRATION_FLOW, flags: query.get( 'flags' ), ...args },
				dashboardLink( path )
			);

		const submit: SubmitHandler< typeof initialize > = ( { slug, providedDependencies } ) => {
			if ( slug !== STEPS.WORDPRESS_MIGRATION.slug ) {
				return;
			}
			const { action, from } = providedDependencies;
			switch ( action ) {
				case 'change-source':
					return browserLocation.assign( identifyUrl( { siteId, siteSlug, from } ) );
				// It isn't theirs to follow, so they start a migration of their own, from the address they gave.
				case 'restart':
					return browserLocation.replace( identifyUrl( { from } ) );
				// Back here once it's bought, or if they change their mind.
				case 'upgrade-plan': {
					const backUrl = window.location.href;
					return browserLocation.assign(
						addQueryArgs(
							{ siteSlug: siteSlugOrId, cancel_to: backUrl, redirect_to: backUrl },
							'/setup/plan-upgrade/'
						)
					);
				}
				case 'dashboard':
					return browserLocation.replace(
						dashboardUrl( `/sites/${ siteSlugOrId }`, { migration: 'completed' } )
					);
				case 'cancelled':
					return browserLocation.replace(
						dashboardUrl( `/sites/${ siteSlugOrId }`, { flash: 'migration-cancelled' } )
					);
				case 'share-access':
					return browserLocation.replace(
						dashboardUrl( `/sites/${ siteSlugOrId }/migration-overview/share-access` )
					);
				// Our team has the migration, and the migration page follows their work.
				default:
					return browserLocation.replace(
						dashboardUrl( `/sites/${ siteSlugOrId }/migration-overview` )
					);
			}
		};

		return { submit };
	},
};

export default wordPressMigrationFlow;
