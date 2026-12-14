import { claimPreviewSiteWithSession } from '@automattic/api-core';
import { Step } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSelector } from 'calypso/state';
import { isCurrentUserEmailVerified } from 'calypso/state/current-user/selectors';
import {
	clearClaimSecret,
	getClaimBlogId,
	getClaimSecret,
} from '../../../flows/claim-preview/claim-secret';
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

const wait = ( ms: number ) => new Promise( ( resolve ) => setTimeout( resolve, ms ) );

function getErrorCode( error: unknown ): string | undefined {
	return ( error as { error?: string } | null )?.error;
}

function recordClaimEvent( name: string, props: Record< string, unknown > = {} ) {
	recordTracksEvent( `calypso_claim_preview_${ name }`, props );
}

/**
 * Keeps an anonymous preview site for the signed-in person, with the secret its claim link
 * carried. There is no confirm step: the claim runs as soon as the person is signed in.
 */
const ClaimPreview: StepType< {
	submits: { blogId: number; siteUrl: string; launchUrl: string };
} > = function ClaimPreview( { navigation } ) {
	const { __ } = useI18n();
	const { submit } = navigation;
	const isEmailVerified = useSelector( isCurrentUserEmailVerified );
	const [ refusal, setRefusal ] = useState< Refusal | null >( null );
	const [ attempt, setAttempt ] = useState( 0 );

	// Strict mode runs effects twice, and a second claim with the same secret would be refused.
	const startedAttemptRef = useRef( -1 );

	useEffect( () => {
		if ( startedAttemptRef.current === attempt ) {
			return;
		}
		startedAttemptRef.current = attempt;

		const blogId = getClaimBlogId();
		const claimSecret = blogId ? getClaimSecret( blogId ) : null;

		if ( ! blogId || ! claimSecret ) {
			recordClaimEvent( 'missing_link', { has_site: !! blogId } );
			setRefusal( 'missing_link' );
			return;
		}

		( async () => {
			for ( let tries = 1; tries <= MAX_ATTEMPTS; tries++ ) {
				try {
					const claim = await claimPreviewSiteWithSession( blogId, claimSecret );

					clearClaimSecret( blogId );
					recordClaimEvent( 'success', { blog_id: claim.blog_id, tries } );
					submit?.( {
						blogId: claim.blog_id,
						siteUrl: claim.site_url,
						launchUrl: claim.launch_url,
					} );
					return;
				} catch ( error ) {
					const code = getErrorCode( error );

					if ( code && RETRYABLE_ERRORS.includes( code ) && tries < MAX_ATTEMPTS ) {
						await wait( RETRY_DELAY_MS );
						continue;
					}

					recordClaimEvent( 'refused', { error: code ?? 'unknown', tries } );

					if ( code && RETRYABLE_ERRORS.includes( code ) ) {
						setRefusal( 'still_setting_up' );
					} else if ( KNOWN_REFUSALS.includes( code as Refusal ) ) {
						// The secret can't succeed again, so a reload shouldn't send it again.
						if ( code === 'preview_site_not_found' ) {
							clearClaimSecret( blogId );
						}
						setRefusal( code as Refusal );
					} else {
						setRefusal( 'unknown' );
					}
					return;
				}
			}
		} )();
	}, [ attempt, submit ] );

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
			subText: __( 'Log in with another account, then open the link again.' ),
			actions: goToSites,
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
						setAttempt( ( current ) => current + 1 );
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
