import { isWpError } from '@automattic/api-core';
import { siteWordPressMigrationConfigureMutation } from '@automattic/api-queries';
import { HelpCenter, Onboard, Visibility } from '@automattic/data-stores';
import { SITE_MIGRATION_FLOW, Step } from '@automattic/onboarding';
import { useMutation } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useEffectEvent, useRef } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { consumeMoveIntent } from 'calypso/landing/stepper/declarative-flow/migration/move-intent';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { recordSignupComplete, SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import wpcom from 'calypso/lib/wp';
import { getSignupIsNewUserAndClear } from 'calypso/signup/storageUtils';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import type { Step as StepType } from '../../types';

export type SiteMigrationPrepareSubmits =
	| { action: 'continue'; siteSlug: string }
	| { action: 'confirm'; siteId: number; siteSlug: string }
	| { action: 'site-unavailable' };

const HELP_CENTER_STORE = HelpCenter.register();

// A migration that's already running, or that our team took over, is on its page.
const isConflict = ( error: unknown ) => isWpError( error ) && error.statusCode === 409;

/**
 * Sets the migration up on its destination, whichever way the customer got here: a paid site they
 * confirmed, or a return from checkout. Setting up resets a migration, so it takes this tab's move
 * intent first (see `move-intent.ts`). Without one, such as after a reload or from a link, the
 * customer confirms the move again.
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
	const {
		mutate: configure,
		error: configureError,
		variables: lastAttempt,
	} = useMutation( siteWordPressMigrationConfigureMutation( siteId ) );

	// Leaving the step is the same whether it's set up, or already running or with our team.
	const leaveTo = ( slug: string ) => ( {
		onSettled: ( _data: unknown, error: unknown ) => {
			if ( ! error || isConflict( error ) ) {
				navigation.submit?.( { action: 'continue', siteSlug: slug } );
			}
		},
	} );

	const start = useEffectEvent( async ( slug: string ) => {
		const intent = consumeMoveIntent( SITE_MIGRATION_FLOW, query );
		if ( ! intent ) {
			return navigation.submit?.( { action: 'confirm', siteId, siteSlug: slug } );
		}
		if ( intent.isNewSite ) {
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
		configure( { source_url: intent.from }, leaveTo( slug ) );
	} );

	useEffect( () => {
		if ( hasStarted.current ) {
			return;
		}
		if ( ! siteId || isError ) {
			hasStarted.current = true;
			navigation.submit?.( { action: 'site-unavailable' } );
		} else if ( siteSlug ) {
			hasStarted.current = true;
			start( siteSlug );
		}
	}, [ siteId, isError, siteSlug, navigation ] );

	if ( configureError && ! isConflict( configureError ) && lastAttempt && siteSlug ) {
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
					<Step.PrimaryButton onClick={ () => configure( lastAttempt, leaveTo( siteSlug ) ) }>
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
