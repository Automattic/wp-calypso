import { isWpError } from '@automattic/api-core';
import { siteWordPressMigrationConfigureMutation } from '@automattic/api-queries';
import { HelpCenter, Onboard, Visibility } from '@automattic/data-stores';
import { SITE_MIGRATION_FLOW, Step } from '@automattic/onboarding';
import { useMutation } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { consumeMoveIntent } from 'calypso/landing/stepper/declarative-flow/migration/move-intent';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { createWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
import { recordSignupComplete, SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import wpcom from 'calypso/lib/wp';
import { getSignupIsNewUserAndClear } from 'calypso/signup/storageUtils';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import type { Step as StepType } from '../../types';

export type SiteMigrationPrepareSubmits =
	| { action: 'continue'; siteSlug: string }
	| { action: 'confirm'; siteId?: number; siteSlug?: string }
	| { action: 'preview-unavailable' }
	| { action: 'site-unavailable' };

type Target = { siteId: number; siteSlug: string; from: string };

const HELP_CENTER_STORE = HelpCenter.register();

// A migration that's already running, or that our team took over, is on its page.
const isConflict = ( error: unknown ) => isWpError( error ) && error.statusCode === 409;

/**
 * Sets the migration up on its destination, whichever way the customer got here: a paid site they
 * confirmed, a return from checkout, or skipping plans for a preview site, which it builds. Setting
 * up resets a migration, so it takes this tab's move intent first (see `move-intent.ts`).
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
	const userId = useSelector( getCurrentUserId );
	const hasStarted = useRef( false );
	const [ target, setTarget ] = useState< Target >();
	const {
		mutate: configure,
		error: configureError,
		variables: lastAttempt,
	} = useMutation( siteWordPressMigrationConfigureMutation( target?.siteId ?? 0 ) );

	// Leaving the step is the same whether it's set up, or already running or with our team.
	const leaveTo = ( slug: string ) => ( {
		onSettled: ( _data: unknown, error: unknown ) => {
			if ( ! error || isConflict( error ) ) {
				navigation.submit?.( { action: 'continue', siteSlug: slug } );
			}
		},
	} );

	const start = useEffectEvent( async ( slug?: string ) => {
		const intent = consumeMoveIntent( SITE_MIGRATION_FLOW, query );
		if ( intent?.destination === 'preview' ) {
			try {
				// A new preview every time: taking over one this customer already has could replace a
				// migration that's still running on it.
				const preview = await createWowFunnelSite( {
					funnelSlug: 'preview',
					funnelArgs: { source: 'migration' },
					// The migrated site gets the post-migration launchpad, not the AI one.
					aiLaunchpadEnabled: false,
				} );
				return setTarget( { ...preview, from: intent.from } );
			} catch {
				return navigation.submit?.( { action: 'preview-unavailable' } );
			}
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
			recordSignupComplete(
				{
					flow: SITE_MIGRATION_FLOW,
					siteId,
					isNewUser: Boolean( getSignupIsNewUserAndClear( userId ) ),
					hasCartItems: true,
					planProductSlug: site?.plan?.product_slug,
					domainProductSlug: undefined,
					intent: SITE_MIGRATION_FLOW,
					startingPoint: SITE_MIGRATION_FLOW,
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
	const configureTarget = useEffectEvent( ( { siteSlug: slug, from }: Target ) =>
		configure( { source_url: from }, leaveTo( slug ) )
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
					<Step.PrimaryButton
						onClick={ () => configure( lastAttempt, leaveTo( target.siteSlug ) ) }
					>
						{ __( 'Try again' ) }
					</Step.PrimaryButton>
					<Step.SecondaryButton onClick={ () => setShowHelpCenter( true ) }>
						{ __( 'Get help' ) }
					</Step.SecondaryButton>
				</Step.CenteredColumnLayout>
			</>
		);
	}

	return (
		<>
			<DocumentHead title={ __( 'Setting up your migration' ) } />
			<Step.Loading title={ __( 'Setting up your migration' ) } />
		</>
	);
};

export default SiteMigrationPrepare;
