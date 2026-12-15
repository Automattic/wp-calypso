import { claimPreviewSite, openPreviewSite } from '@automattic/api-core';
import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import { Step } from '@automattic/onboarding';
import { Button } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { pollUntil } from 'calypso/landing/stepper/utils/poll-until';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { Step as StepType } from '../../types';

/** A new preview can need about a minute before it can be shown or claimed. */
const POLL_OPTIONS = { maxAttempts: 40, intervalMs: 3000 };
const NOT_READY_ERRORS = [ 'preview_site_not_ready', 'preview_site_busy' ];

type Result = { url: string } | { error: string };

/**
 * Asks until WordPress.com answers with an address or with an error that waiting won't fix.
 */
function waitForUrl( request: () => Promise< string | null > ): Promise< Result > {
	return pollUntil< Result >( async () => {
		try {
			const url = await request();
			return url ? { url } : undefined;
		} catch ( error ) {
			const code = ( error as { code?: string } | null )?.code ?? 'unknown';
			return NOT_READY_ERRORS.includes( code ) ? undefined : { error: code };
		}
	}, POLL_OPTIONS ).catch( () => ( { error: 'timeout' } ) );
}

/**
 * Both halves of keeping an anonymous preview: `open` saves the link's secret in a cookie and shows
 * the site, and `claim` moves the site to the signed-in user.
 */
const ClaimPreview: StepType< {
	submits: { url: string };
	accepts: { claimSecret?: string | null };
} > = function ClaimPreview( { navigation, stepName, claimSecret } ) {
	const { __ } = useI18n();
	const { submit } = navigation;
	const blogId = Number( useQuery().get( 'site' ) );
	const isOpening = stepName === 'open';
	const [ error, setError ] = useState< string | null >( null );
	// Strict mode runs effects twice, and a claim works only once.
	const hasStarted = useRef( false );

	const run = useCallback( async () => {
		setError( null );

		const result = await waitForUrl( async () =>
			isOpening
				? ( await openPreviewSite( blogId, claimSecret ) ).preview_url
				: ( await claimPreviewSite( blogId, getTracksAnonymousUserId() ) ).launch_url
		);

		recordTracksEvent( 'calypso_claim_preview_result', {
			step: stepName,
			result: 'error' in result ? result.error : 'success',
		} );

		if ( 'error' in result ) {
			setError( result.error );
		} else {
			submit?.( result );
		}
	}, [ blogId, claimSecret, isOpening, stepName, submit ] );

	useEffect( () => {
		if ( ! hasStarted.current ) {
			hasStarted.current = true;
			run();
		}
	}, [ run ] );

	if ( ! error ) {
		return (
			<Step.Loading
				title={ isOpening ? __( 'Opening your site…' ) : __( 'Adding the site to your account…' ) }
			/>
		);
	}

	const messages: Record< string, { heading: string; subText: string } > = {
		preview_site_not_found: {
			heading: __( 'This link can’t be used' ),
			subText: __(
				'If you already kept this site, it is in your account. If not, open the link you were given again, in this browser.'
			),
		},
		preview_site_claim_forbidden: {
			heading: __( 'This account can’t keep a preview' ),
			subText: __( 'Log in with another account, then open your link again.' ),
		},
		preview_site_limit_reached: {
			heading: __( 'You have too many previews' ),
			subText: __(
				'Launch or remove one, then open your link again. Confirming your email also lets you keep more.'
			),
		},
	};
	const message = messages[ error ];
	const heading = message?.heading ?? __( 'Your site isn’t ready yet' );

	return (
		<>
			<DocumentHead title={ heading } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				heading={
					<Step.Heading
						text={ heading }
						subText={
							message?.subText ?? __( 'It is taking longer than usual. Try again in a moment.' )
						}
						align="center"
					/>
				}
			>
				<div style={ { textAlign: 'center' } }>
					{ message ? (
						<Button __next40pxDefaultSize variant="primary" href="/sites">
							{ __( 'Go to my sites' ) }
						</Button>
					) : (
						<Button __next40pxDefaultSize variant="primary" onClick={ run }>
							{ __( 'Try again' ) }
						</Button>
					) }
				</div>
			</Step.CenteredColumnLayout>
		</>
	);
};

export default ClaimPreview;
