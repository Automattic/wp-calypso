import { getStaticSiteImportErrorCode, isWpError } from '@automattic/api-core';
import {
	createStaticSiteImportSessionMutation,
	siteWordPressMigrationConfigureMutation,
} from '@automattic/api-queries';
import { HelpCenter, Onboard, Visibility } from '@automattic/data-stores';
import { SITE_MIGRATION_FLOW, STATIC_SITE_IMPORT_FLOW, Step } from '@automattic/onboarding';
import { useMutation } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { consumeMoveIntent } from 'calypso/landing/stepper/declarative-flow/migration/move-intent';
import {
	canUseStaticSiteImport,
	type StaticImportIssue,
} from 'calypso/landing/stepper/declarative-flow/migration/static-import';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { getSiteAddresses, isSiteAddress } from 'calypso/landing/stepper/utils/site-address';
import { createWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
import { recordSignupComplete, SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import { addSchemeIfMissing } from 'calypso/lib/url';
import wpcom from 'calypso/lib/wp';
import { getSignupIsNewUserAndClear } from 'calypso/signup/storageUtils';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import type { Step as StepType } from '../../types';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

export type SiteMigrationPrepareSubmits =
	/** A WordPress source's migration, set up on its site. */
	| { action: 'wp-migration'; siteId: number; siteSlug: string }
	/** A static source's import, started for its site, for the flow to show as it copies. */
	| {
			action: 'static-migration';
			siteId: number;
			siteSlug: string;
			importSessionId: string;
			/** A preview the customer hasn't bought, built for this move. */
			isPreview: boolean;
			/** A site checkout created for this move goes live once the move lands on it. */
			launch: boolean;
	  }
	| { action: 'confirm'; siteId?: number; siteSlug?: string }
	/** A static source's import couldn't start, which the confirmation explains. */
	| {
			action: 'import-issue';
			issue: StaticImportIssue | 'wordpress';
			siteId?: number;
			siteSlug?: string;
	  }
	| { action: 'preview-unavailable' }
	| { action: 'site-unavailable' };

type Target = { siteId: number; siteSlug: string; from: string };

const HELP_CENTER_STORE = HelpCenter.register();

// A migration that's already running, or that our team took over, is on its page.
const isConflict = ( error: unknown ) => isWpError( error ) && error.statusCode === 409;

const getImportIssue = ( error: unknown ): StaticImportIssue | 'wordpress' => {
	switch ( getStaticSiteImportErrorCode( error ) ) {
		// The server found WordPress behind the source, which a site migration moves whole.
		case 'static_site_import_source_is_wordpress':
			return 'wordpress';
		case 'static_site_import_source_refused':
			return 'refused';
		default:
			return 'unavailable';
	}
};

/**
 * Sets the migration up on its destination, whichever way the customer got here: a paid site they
 * confirmed, a return from checkout, or skipping plans for a preview site, which it builds. Setting
 * up resets a migration, so it takes this tab's move intent first (see `move-intent.ts`).
 *
 * A static source is imported rather than migrated: this starts its import session, which the next
 * step names the site as the destination of.
 */
const SiteMigrationPrepare: StepType< {
	submits: SiteMigrationPrepareSubmits;
} > = function SiteMigrationPrepare( { navigation } ) {
	const { __ } = useI18n();
	const { setShowHelpCenter } = useDispatch( HELP_CENTER_STORE );
	const query = useQuery();
	const siteId = Number( query.get( 'siteId' ) );
	const { data: site, isError } = useSiteQuery( siteId || undefined );
	const siteSlug = site?.slug;
	const isStaticSource = canUseStaticSiteImport(
		query.get( 'platform' ) as ImporterPlatform | null,
		query.get( 'from' )
	);
	const userId = useSelector( getCurrentUserId );
	const hasStarted = useRef( false );
	const [ target, setTarget ] = useState< Target >();
	const {
		mutate: configure,
		error: configureError,
		variables: lastAttempt,
	} = useMutation( siteWordPressMigrationConfigureMutation( target?.siteId ?? 0 ) );

	// Leaving the step is the same whether it's set up, or already running or with our team.
	const leaveTo = ( { siteId: id, siteSlug: slug }: Target ) => ( {
		onSettled: ( _data: unknown, error: unknown ) => {
			if ( ! error || isConflict( error ) ) {
				navigation.submit?.( { action: 'wp-migration', siteId: id, siteSlug: slug } );
			}
		},
	} );

	const { mutateAsync: createImportSession } = useMutation(
		createStaticSiteImportSessionMutation()
	);

	/**
	 * Starts a static source's import, or sends the customer back to the confirmation with why it
	 * couldn't. The server hands back this customer's live import of the same source rather than
	 * starting another, and one already going to another site keeps going there.
	 */
	const startImport = async ( from: string, slug?: string ) => {
		let issue: StaticImportIssue | 'wordpress';
		try {
			const session = await createImportSession( addSchemeIfMissing( from.trim(), 'https' ) );
			if (
				! session.site_url ||
				( slug && isSiteAddress( session.site_url, getSiteAddresses( slug, site ) ) )
			) {
				return session.session_id;
			}
			issue = 'moving';
		} catch ( error ) {
			issue = getImportIssue( error );
		}
		navigation.submit?.( {
			action: 'import-issue',
			issue,
			siteId: slug ? siteId : undefined,
			siteSlug: slug,
		} );
	};

	const start = useEffectEvent( async ( slug?: string ) => {
		const intent = consumeMoveIntent( SITE_MIGRATION_FLOW, query );
		if ( intent?.destination === 'preview' ) {
			// An import's session comes first: the preview funnel delivers it as soon as the site is built.
			const importSessionId = isStaticSource ? await startImport( intent.from ) : undefined;
			if ( isStaticSource && ! importSessionId ) {
				return;
			}
			let preview;
			try {
				// A new preview every time: taking over one this customer already has could replace a
				// migration that's still running on it.
				preview = await createWowFunnelSite(
					importSessionId
						? { funnelSlug: 'preview', funnelArgs: { import_session_id: importSessionId } }
						: {
								funnelSlug: 'preview',
								funnelArgs: { source: 'migration' },
								// The migrated site gets the post-migration launchpad, not the AI one.
								aiLaunchpadEnabled: false,
							}
				);
			} catch {
				return navigation.submit?.( { action: 'preview-unavailable' } );
			}
			if ( importSessionId ) {
				return navigation.submit?.( {
					action: 'static-migration',
					siteId: preview.siteId,
					siteSlug: preview.siteSlug,
					importSessionId,
					isPreview: true,
					launch: false,
				} );
			}
			return setTarget( { ...preview, from: intent.from } );
		}
		if ( ! slug ) {
			// A preview's URL without its intent, such as in a tab a sign-in email opened: confirm
			// again there, which comes straight back for the preview.
			if ( query.get( 'preview' ) === '1' ) {
				return navigation.submit?.( { action: 'confirm' } );
			}
			// Otherwise checkout named no site, and the customer shouldn't be asked to commit, and pay,
			// again.
			return navigation.submit?.( { action: 'site-unavailable' } );
		}
		if ( ! intent ) {
			return navigation.submit?.( { action: 'confirm', siteId, siteSlug: slug } );
		}
		if ( intent.destination === 'new' ) {
			// A static import's signup keeps its own intent, so it can still be told apart.
			const signupIntent = isStaticSource ? STATIC_SITE_IMPORT_FLOW : SITE_MIGRATION_FLOW;
			recordSignupComplete(
				{
					flow: SITE_MIGRATION_FLOW,
					siteId,
					isNewUser: Boolean( getSignupIsNewUserAndClear( userId ) ),
					hasCartItems: true,
					planProductSlug: site?.plan?.product_slug,
					domainProductSlug: undefined,
					intent: signupIntent,
					startingPoint: signupIntent,
					signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.NOT_SET,
					framework: 'stepper',
					theme: undefined,
					isBlankCanvas: undefined,
					isTransfer: undefined,
					isMapping: undefined,
					goals: undefined,
				},
				true
			);
			// Logged-in checkout creates the site without the flow's site params, so apply them here
			// (signed out, checkout already has). They don't block the migration.
			await Promise.allSettled( [
				wpcom.req.post(
					{ path: `/sites/${ siteId }/settings`, apiVersion: '1.4' },
					{},
					{
						blogname: __( 'My Site' ),
						blog_public: Visibility.PublicNotIndexed,
						wpcom_public_coming_soon: 1,
					}
				),
				wpcom.req.post(
					{ path: `/sites/${ siteId }/site-intent`, apiNamespace: 'wpcom/v2' },
					{},
					{ site_intent: Onboard.SiteIntent.SiteMigration }
				),
			] );
		}
		if ( isStaticSource ) {
			const importSessionId = await startImport( intent.from, slug );
			if ( ! importSessionId ) {
				return;
			}
			return navigation.submit?.( {
				action: 'static-migration',
				siteId,
				siteSlug: slug,
				importSessionId,
				isPreview: false,
				launch: intent.destination === 'new',
			} );
		}
		setTarget( { siteId, siteSlug: slug, from: intent.from } );
	} );

	useEffect( () => {
		if ( hasStarted.current ) {
			return;
		}
		if ( ! siteId ) {
			hasStarted.current = true;
			start();
		} else if ( isError ) {
			hasStarted.current = true;
			navigation.submit?.( { action: 'site-unavailable' } );
		} else if ( siteSlug ) {
			hasStarted.current = true;
			start( siteSlug );
		}
	}, [ siteId, isError, siteSlug, navigation ] );

	// Configured once the site is known. `useMutation` rebinds to it in its own, earlier effect, so
	// this one must stay after it.
	const configureTarget = useEffectEvent( ( configured: Target ) =>
		configure( { source_url: configured.from }, leaveTo( configured ) )
	);
	useEffect( () => {
		if ( target ) {
			configureTarget( target );
		}
	}, [ target ] );

	if ( configureError && ! isConflict( configureError ) && lastAttempt && target ) {
		return (
			<>
				<DocumentHead title={ __( 'We couldn’t prepare your site' ) } />
				<Step.CenteredColumnLayout
					columnWidth={ 8 }
					topBar={ <Step.TopBar /> }
					heading={
						<Step.Heading
							text={ __( 'We couldn’t prepare your site' ) }
							subText={ __( 'Please try again, or get help from our team.' ) }
						/>
					}
				>
					<Step.PrimaryButton onClick={ () => configure( lastAttempt, leaveTo( target ) ) }>
						{ __( 'Try again' ) }
					</Step.PrimaryButton>
					<Step.SecondaryButton onClick={ () => setShowHelpCenter( true ) }>
						{ __( 'Get help' ) }
					</Step.SecondaryButton>
				</Step.CenteredColumnLayout>
			</>
		);
	}

	const title = isStaticSource ? __( 'Checking your site' ) : __( 'Setting up your site' );
	return (
		<>
			<DocumentHead title={ title } />
			<Step.Loading title={ title } />
		</>
	);
};

export default SiteMigrationPrepare;
