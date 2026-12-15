import { claimPreviewSiteWithSession, type PreviewSiteClaim } from '@automattic/api-core';
import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import { Step } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import {
	clearClaimSecret,
	getClaimBlogId,
	getClaimSecret,
} from 'calypso/landing/stepper/utils/claim-preview-secret';
import { pollUntil } from 'calypso/landing/stepper/utils/poll-until';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useDispatch, useSelector } from 'calypso/state';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import { isCurrentUserEmailVerified } from 'calypso/state/current-user/selectors';
import type { Step as StepType } from '../../types';

/**
 * A claim answers "not ready" until the app's owner holds the finished preview, which can take a
 * few seconds after it is made, and "busy" while another request holds the preview.
 */
const RETRY_DELAY_MS = 3000;
const MAX_ATTEMPTS = 20;

const RETRYABLE_ERRORS = [ 'preview_site_not_ready', 'preview_site_busy' ];

type Refusal =
	| 'missing_link'
	| 'preview_site_not_found'
	| 'preview_site_claim_forbidden'
	| 'preview_site_limit_reached'
	| 'still_setting_up'
	| 'unknown';

const KNOWN_REFUSALS: Refusal[] = [
	'preview_site_not_found',
	'preview_site_claim_forbidden',
	'preview_site_limit_reached',
];

type ClaimOutcome =
	{ claim: PreviewSiteClaim } | { refusal: Refusal; code?: string } | { cancelled: true };

/**
 * One claim request. Undefined while the preview is still being set up, so `pollUntil` asks again.
 */
async function requestClaim(
	blogId: number,
	claimSecret: string | null
): Promise< ClaimOutcome | undefined > {
	try {
		return {
			claim: await claimPreviewSiteWithSession( blogId, claimSecret, getTracksAnonymousUserId() ),
		};
	} catch ( error ) {
		// The v2 API names the error in `code`.
		const code = ( error as { code?: string } | null )?.code;

		if ( code && RETRYABLE_ERRORS.includes( code ) ) {
			return undefined;
		}

		const isKnown = KNOWN_REFUSALS.includes( code as Refusal );
		return { refusal: isKnown ? ( code as Refusal ) : 'unknown', code };
	}
}

function recordClaimEvent( name: string, props: Record< string, unknown > = {} ) {
	recordTracksEvent( `calypso_claim_preview_${ name }`, props );
}

/**
 * Keeps an anonymous preview site for the signed-in person, with the secret its claim link
 * carried. There is no confirm step: the claim runs as soon as the person is signed in.
 */
const ClaimPreview: StepType< {
	submits: { launchUrl: string };
} > = function ClaimPreview( { navigation } ) {
	const { __ } = useI18n();
	const { submit } = navigation;
	const dispatch = useDispatch();
	const isEmailVerified = useSelector( isCurrentUserEmailVerified );
	const [ refusal, setRefusal ] = useState< Refusal | null >( null );
	const isMountedRef = useRef( false );
	// Strict mode runs effects twice, and a second claim with the same secret would be refused.
	const hasStartedRef = useRef( false );

	const runClaim = useCallback( async () => {
		const blogId = getClaimBlogId();
		const claimSecret = blogId ? getClaimSecret( blogId ) : null;

		// Without a secret in the link, WordPress.com looks for the one it saved in a cookie when
		// this browser made the preview.
		if ( ! blogId ) {
			recordClaimEvent( 'missing_link', { has_site: false } );
			setRefusal( 'missing_link' );
			return;
		}

		let tries = 0;
		const outcome = await pollUntil< ClaimOutcome >(
			( attempt ) => {
				tries = attempt;
				return isMountedRef.current
					? requestClaim( blogId, claimSecret )
					: Promise.resolve( { cancelled: true } );
			},
			{ maxAttempts: MAX_ATTEMPTS, intervalMs: RETRY_DELAY_MS }
		).catch( (): ClaimOutcome => ( { refusal: 'still_setting_up' } ) );

		if ( 'cancelled' in outcome ) {
			return;
		}

		if ( 'claim' in outcome ) {
			clearClaimSecret( blogId );
			recordClaimEvent( 'success', { blog_id: outcome.claim.blog_id, tries } );
			submit?.( { launchUrl: outcome.claim.launch_url } );
			return;
		}

		const refusal =
			! claimSecret && outcome.refusal === 'preview_site_not_found'
				? 'missing_link'
				: outcome.refusal;

		recordClaimEvent( 'refused', {
			error: outcome.code ?? outcome.refusal,
			has_secret: !! claimSecret,
			tries,
		} );
		// The secret can't succeed again, so a reload shouldn't send it again.
		if ( claimSecret && outcome.refusal === 'preview_site_not_found' ) {
			clearClaimSecret( blogId );
		}
		setRefusal( refusal );
	}, [ submit ] );

	useEffect( () => {
		isMountedRef.current = true;
		return () => {
			isMountedRef.current = false;
		};
	}, [] );

	useEffect( () => {
		if ( hasStartedRef.current ) {
			return;
		}
		hasStartedRef.current = true;
		runClaim();
	}, [ runClaim ] );

	if ( ! refusal ) {
		return <Step.Loading title={ __( 'Adding the site to your account…' ) } />;
	}

	const goToSites = (
		<Button __next40pxDefaultSize variant="primary" href="/sites">
			{ __( 'Go to my sites' ) }
		</Button>
	);
	const buildNewSite = (
		<Button __next40pxDefaultSize variant="secondary" href="/setup/onboarding">
			{ __( 'Build a new site' ) }
		</Button>
	);

	const screens: Record< Refusal, { heading: string; subText: string; actions: JSX.Element } > = {
		missing_link: {
			heading: __( 'Open your link again' ),
			subText: __(
				'This page needs the link you were given to keep your site. Open that link again, in this browser.'
			),
			actions: goToSites,
		},
		preview_site_not_found: {
			heading: __( 'This link can’t be used' ),
			subText: __(
				'It was already used, or the preview it points to has been taken down. If you kept this site earlier, it is in your account under Sites.'
			),
			actions: (
				<>
					{ goToSites }
					{ buildNewSite }
				</>
			),
		},
		preview_site_claim_forbidden: {
			heading: __( 'This account can’t keep a preview' ),
			subText: __( 'Log in with another account to keep this site.' ),
			// The secret stays in this tab, so the claim runs again once they are back.
			actions: (
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ () => dispatch( redirectToLogout( window.location.href ) ) }
				>
					{ __( 'Log in with another account' ) }
				</Button>
			),
		},
		preview_site_limit_reached: {
			heading: __( 'You have too many previews' ),
			subText: isEmailVerified
				? __( 'Launch or remove one first, then open the link again.' )
				: __( 'Confirm your email to keep more previews, then open the link again.' ),
			actions: goToSites,
		},
		still_setting_up: {
			heading: __( 'Your site is still being set up' ),
			subText: __( 'It is taking longer than usual. Nothing is lost: try again in a moment.' ),
			actions: (
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ () => {
						setRefusal( null );
						runClaim();
					} }
				>
					{ __( 'Try again' ) }
				</Button>
			),
		},
		unknown: {
			heading: __( 'We couldn’t keep this site' ),
			subText: __( 'Something went wrong. Open the link again to try once more.' ),
			actions: goToSites,
		},
	};
	const screen = screens[ refusal ];

	return (
		<>
			<DocumentHead title={ screen.heading } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				heading={ <Step.Heading text={ screen.heading } subText={ screen.subText } /> }
			>
				<HStack justify="center" wrap>
					{ screen.actions }
				</HStack>
			</Step.CenteredColumnLayout>
		</>
	);
};

export default ClaimPreview;
