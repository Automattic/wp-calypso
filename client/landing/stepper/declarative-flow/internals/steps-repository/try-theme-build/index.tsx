import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { Step } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import DocumentHead from 'calypso/components/data/document-head';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import {
	PREVIEW_FUNNEL,
	createAnonymousTryThemeSite,
	createTryThemeSite,
	forgetTryThemeSite,
	getAnonymousTryThemeGuestUrl,
	getRememberedTryThemeSite,
	getTryThemeErrorCode,
	getTryThemeFailure,
	getTryThemeDetails,
	getTryThemeFallbackUrl,
	getTryThemeRequest,
	getTryThemeSiteSlug,
	getTryThemeVariationPreviewUrl,
	isAnonymousTryThemeClosed,
	waitForAnonymousTryThemeReady,
	waitForTryThemeInstall,
	type TryThemeDetails,
	type TryThemeFailure,
} from 'calypso/landing/stepper/utils/try-theme';
import {
	isWowFunnelWaitTimeout,
	waitForWowFunnelReady,
} from 'calypso/landing/stepper/utils/wow-funnel';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { TryThemeLoading, type TryThemeStage } from './loading';
import type { Step as StepType } from '../../types';

/**
 * How many more waits a visitor whose site is slow is offered.
 */
const MAX_RETRIES = 2;

/** Tracks props every calypso_theme_try_* event carries. */
type TryThemeEventProps = {
	theme: string;
	style_variation?: string;
	attempt: number;
	anonymous?: true;
};

type Outcome =
	{ kind: 'building' } | { kind: 'slow' } | { kind: 'failed'; failure: TryThemeFailure };

/**
 * Makes a new preview site with the theme on the URL active: "Try this theme" on the theme
 * showcase. A signed-in visitor goes to its dashboard Overview; a signed-out one, to a preview made
 * without an account (see the flow's README).
 *
 * Everything comes from the URL (`?theme=&style_variation=`), as the showcase links here. A reload
 * waits on the site this tab already made rather than making another.
 */
const TryThemeBuild: StepType< {
	submits: { action: 'no-theme' };
} > = function TryThemeBuild( { navigation } ) {
	const { __ } = useI18n();
	const query = useQuery();
	const request = getTryThemeRequest( query );
	const theme = request?.theme;
	const styleVariation = request?.styleVariation;
	const isLoggedIn = useSelector( isUserLoggedIn );

	const [ attempt, setAttempt ] = useState( 0 );
	const [ outcome, setOutcome ] = useState< Outcome >( { kind: 'building' } );
	const [ stage, setStage ] = useState< 'checking' | TryThemeStage >( 'checking' );

	// Strict mode mounts effects twice; one site per attempt.
	const startedAttemptRef = useRef( -1 );
	// Whether the step is still on screen. Set again on Strict Mode's second mount, which the attempt
	// guard below keeps from starting another site, so the first run carries on.
	const isMountedRef = useRef( false );
	useEffect( () => {
		isMountedRef.current = true;
		return () => {
			isMountedRef.current = false;
		};
	}, [] );

	useEffect( () => {
		if ( startedAttemptRef.current === attempt ) {
			return;
		}
		startedAttemptRef.current = attempt;

		if ( ! theme ) {
			navigation.submit?.( { action: 'no-theme' } );
			return;
		}
		const tryRequest = { theme, styleVariation };
		const startedAt = Date.now();
		// A run the visitor has left, or that a retry replaced, stops at its next await: no outcome,
		// no events, and no redirect away from wherever they went. A site it made stays remembered
		// for this tab, so coming back waits on it.
		const isCurrent = () => isMountedRef.current && startedAttemptRef.current === attempt;
		const eventProps: TryThemeEventProps = {
			theme,
			// Left out without one: Tracks would record null as the string "null".
			...( styleVariation ? { style_variation: styleVariation } : {} ),
			attempt,
			...( isLoggedIn ? {} : { anonymous: true } ),
		};
		const reportFailure = ( error: unknown, reason?: string ) => {
			const failure = getTryThemeFailure( error );
			recordTracksEvent( 'calypso_theme_try_failed', {
				...eventProps,
				reason: reason ?? failure,
				code: getTryThemeErrorCode( error ),
				ms_to_fail: Date.now() - startedAt,
			} );
			return failure;
		};

		if ( ! isLoggedIn ) {
			setStage( 'creating' );
			( async () => {
				recordTracksEvent( 'calypso_theme_try_start', eventProps );
				let site;
				try {
					site = await createAnonymousTryThemeSite( tryRequest );
				} catch ( error ) {
					if ( ! isCurrent() ) {
						return;
					}
					const isClosed = isAnonymousTryThemeClosed( error );
					const failure = reportFailure( error, isClosed ? 'anonymous_closed' : undefined );
					if ( isClosed ) {
						browserLocation.replace(
							addQueryArgs( window.location.href, { require_account: '1' } )
						);
						return;
					}
					setOutcome( { kind: 'failed', failure } );
					return;
				}

				const wait = await waitForAnonymousTryThemeReady( site.blogId, {
					onSteps: ( steps ) => {
						if ( isCurrent() && steps.site ) {
							setStage( 'theme' );
						}
					},
					shouldContinue: isCurrent,
				} );
				if ( ! isCurrent() ) {
					return;
				}
				setStage( 'opening' );
				const guestUrl =
					wait === 'ready' ? await getAnonymousTryThemeGuestUrl( site.blogId ) : null;
				if ( ! isCurrent() ) {
					return;
				}
				recordTracksEvent( 'calypso_theme_try_ready', {
					...eventProps,
					blog_id: site.blogId,
					theme_install: wait,
					ms_to_ready: Date.now() - startedAt,
				} );
				browserLocation.replace( guestUrl ?? site.url );
			} )();
			return;
		}

		( async () => {
			let site = getRememberedTryThemeSite( tryRequest );
			if ( ! site ) {
				recordTracksEvent( 'calypso_theme_try_start', eventProps );
				try {
					site = await createTryThemeSite( tryRequest );
				} catch ( error ) {
					if ( ! isCurrent() ) {
						return;
					}
					setOutcome( { kind: 'failed', failure: reportFailure( error ) } );
					return;
				}
			}

			// Left while the site was being made: it stays remembered, and nothing more is polled.
			if ( ! isCurrent() ) {
				return;
			}
			setStage( 'creating' );
			const siteIdentifier = String( site.siteId );
			try {
				// Includes the hand-off wait: a preview from the fleet is the visitor's from the claim
				// (the preview funnel's hand_off_at_claim), so their Jetpack token comes without a
				// purchase, and this waits for it before opening the site.
				await waitForWowFunnelReady( { funnelSlug: PREVIEW_FUNNEL, siteIdentifier } );
				if ( ! isCurrent() ) {
					return;
				}
				// The theme goes on after the site is ready.
				setStage( 'theme' );
				const install = await waitForTryThemeInstall( site );
				if ( ! isCurrent() ) {
					return;
				}
				if ( install === 'failed' ) {
					recordTracksEvent( 'calypso_theme_try_failed', {
						...eventProps,
						reason: 'theme_install',
						blog_id: site.siteId,
						ms_to_fail: Date.now() - startedAt,
					} );
					forgetTryThemeSite();
					setOutcome( { kind: 'failed', failure: 'unavailable' } );
					return;
				}
				setStage( 'opening' );
				// Resolved only now: the address changes when the site becomes Atomic.
				const siteSlug = await getTryThemeSiteSlug( site );
				if ( ! isCurrent() ) {
					return;
				}
				// On a timeout the visitor goes in anyway: the theme switches once its install runs.
				recordTracksEvent( 'calypso_theme_try_ready', {
					...eventProps,
					blog_id: site.siteId,
					theme_install: install,
					ms_to_ready: Date.now() - startedAt,
				} );
				forgetTryThemeSite();
				browserLocation.replace( dashboardLink( `/sites/${ siteSlug }` ) );
			} catch ( error ) {
				if ( ! isCurrent() ) {
					return;
				}
				const slow = isWowFunnelWaitTimeout( error );
				recordTracksEvent( 'calypso_theme_try_failed', {
					...eventProps,
					reason: slow ? 'timeout' : 'site_setup',
					blog_id: site.siteId,
					timed_out: slow,
					ms_to_fail: Date.now() - startedAt,
				} );
				setOutcome(
					slow && attempt < MAX_RETRIES ? { kind: 'slow' } : { kind: 'failed', failure: 'failed' }
				);
			}
		} )();
	}, [ attempt, isLoggedIn, navigation, styleVariation, theme ] );

	// The theme's name and screenshot, for the loading screen, and its tier, for the signup link a
	// visitor who can't try it is offered. The link waits for it, so a premium theme is never sent to
	// signup as a free one; a lookup that fails settles without a tier (getTryThemeDetails()).
	const [ details, setDetails ] = useState< ( TryThemeDetails & { theme: string } ) | null >(
		null
	);
	useEffect( () => {
		if ( ! theme ) {
			return;
		}
		let isLive = true;
		getTryThemeDetails( theme ).then(
			( themeDetails ) => isLive && setDetails( { ...themeDetails, theme } )
		);
		return () => {
			isLive = false;
		};
	}, [ theme ] );
	const themeDetails = details && details.theme === theme ? details : null;
	const variation =
		styleVariation && styleVariation !== 'default'
			? themeDetails?.styleVariations?.find( ( { slug } ) => slug === styleVariation )
			: undefined;
	const variationPreviewUrl =
		themeDetails && variation
			? getTryThemeVariationPreviewUrl( themeDetails.stylesheet, variation.title )
			: undefined;
	const isFallbackReady = !! themeDetails;

	const tryAgain = () => {
		setOutcome( { kind: 'building' } );
		setStage( 'checking' );
		setAttempt( ( current ) => current + 1 );
	};

	if ( outcome.kind === 'building' || ! request ) {
		if ( stage === 'checking' ) {
			return <Step.Loading title={ __( 'Please wait…' ) } />;
		}
		return (
			<TryThemeLoading
				stage={ stage }
				themeName={ themeDetails?.name }
				screenshot={ themeDetails?.screenshot }
				variationPreviewUrl={ variationPreviewUrl }
			/>
		);
	}

	const backToTheme = (
		<Button variant="secondary" href={ `/theme/${ encodeURIComponent( request.theme ) }` }>
			{ __( 'Back to the theme' ) }
		</Button>
	);

	let heading: string;
	let subText: string;
	let actions: JSX.Element;

	if ( outcome.kind === 'slow' ) {
		heading = __( 'Your site is almost ready' );
		subText = __( 'Setting it up is taking longer than usual.' );
		actions = (
			<Button variant="primary" onClick={ tryAgain }>
				{ __( 'Keep waiting' ) }
			</Button>
		);
	} else {
		switch ( outcome.failure ) {
			case 'unverified_limit':
				heading = __( 'Confirm your email to try another theme' );
				subText = __(
					'You can try one theme on a new site before you confirm your email address. Confirm it from the email we sent you, then try this theme again.'
				);
				actions = (
					<>
						{ backToTheme }
						<Button variant="primary" onClick={ tryAgain }>
							{ __( 'Try again' ) }
						</Button>
					</>
				);
				break;
			case 'limit':
				heading = __( "You've reached the limit for sites you're trying" );
				subText = __(
					'Launch or delete one of the sites you are trying out, then try this theme again.'
				);
				actions = (
					<>
						{ backToTheme }
						<Button variant="primary" href="/sites">
							{ __( 'Go to your sites' ) }
						</Button>
					</>
				);
				break;
			case 'rate_limited':
				heading = __( 'Your site is on its way' );
				subText = __(
					"You've tried a few themes in a short time, or a site is still being set up for you. Wait a little, then try this theme again."
				);
				actions = (
					<>
						{ backToTheme }
						<Button variant="primary" onClick={ tryAgain }>
							{ __( 'Try again' ) }
						</Button>
					</>
				);
				break;
			default:
				heading = __( "We couldn't set up a site to try this theme" );
				subText = __( 'You can still start a site with it.' );
				actions = (
					<>
						{ backToTheme }
						<Button
							variant="primary"
							href={ getTryThemeFallbackUrl( request, themeDetails?.tier ) }
							disabled={ ! isFallbackReady }
							isBusy={ ! isFallbackReady }
						>
							{ __( 'Start a site with this theme' ) }
						</Button>
					</>
				);
		}
	}

	return (
		<>
			<DocumentHead title={ heading } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				verticalAlign="center"
				className="try-theme-build__message"
				heading={ <Step.Heading text={ heading } subText={ subText } align="center" /> }
			>
				<HStack justify="center">{ actions }</HStack>
			</Step.CenteredColumnLayout>
		</>
	);
};

export default TryThemeBuild;
