import { claimPreviewSite } from '@automattic/api-core';
import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import { Step } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { pollUntil } from 'calypso/landing/stepper/utils/poll-until';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { Step as StepType } from '../../types';

/** A preview can't be claimed until it is fully set up. */
const POLL_OPTIONS = { maxAttempts: 20, intervalMs: 3000 };
const NOT_READY_ERRORS = [ 'preview_site_not_ready', 'preview_site_busy' ];

type Result = { launchUrl: string } | { error: string };

async function claim( blogId: number ): Promise< Result > {
	if ( ! blogId ) {
		return { error: 'preview_site_not_found' };
	}

	return pollUntil< Result >( async () => {
		try {
			const { launch_url: launchUrl } = await claimPreviewSite(
				blogId,
				getTracksAnonymousUserId()
			);
			return { launchUrl };
		} catch ( error ) {
			const code = ( error as { code?: string } | null )?.code ?? 'unknown';
			return NOT_READY_ERRORS.includes( code ) ? undefined : { error: code };
		}
	}, POLL_OPTIONS ).catch( () => ( { error: 'timeout' } ) );
}

/**
 * Moves an anonymous preview site to the signed-in user. Clicking "Keep this site" on the preview was
 * the confirmation, so it starts right away.
 */
const ClaimPreview: StepType< {
	submits: { launchUrl: string };
} > = function ClaimPreview( { navigation } ) {
	const { __ } = useI18n();
	const { submit } = navigation;
	const blogId = Number( useQuery().get( 'site' ) );
	const [ error, setError ] = useState< string | null >( null );
	// A claim works only once, and `submit` can change between renders.
	const hasStarted = useRef( false );

	useEffect( () => {
		if ( hasStarted.current ) {
			return;
		}
		hasStarted.current = true;

		claim( blogId ).then( ( result ) => {
			recordTracksEvent( 'calypso_claim_preview_result', {
				result: 'error' in result ? result.error : 'success',
			} );

			if ( 'error' in result ) {
				setError( result.error );
			} else {
				submit?.( result );
			}
		} );
	}, [ blogId, submit ] );

	if ( ! error ) {
		return <Step.Loading title={ __( 'Adding the site to your account…' ) } />;
	}

	const messages: Record< string, { heading: string; subText: string } > = {
		preview_site_not_found: {
			heading: __( 'This site can’t be kept' ),
			subText: __(
				'If you already kept it, it is in your account. If not, open the link you were given again, in this browser.'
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
	const heading = message?.heading ?? __( 'We couldn’t add the site yet' );

	return (
		<>
			<DocumentHead title={ heading } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				heading={
					<Step.Heading
						text={ heading }
						subText={ message?.subText ?? __( 'Try again in a moment.' ) }
						align="center"
					/>
				}
			>
				<HStack justify="center">
					{ message ? (
						<Button __next40pxDefaultSize variant="primary" href="/sites">
							{ __( 'Go to my sites' ) }
						</Button>
					) : (
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ () => window.location.reload() }
						>
							{ __( 'Try again' ) }
						</Button>
					) }
				</HStack>
			</Step.CenteredColumnLayout>
		</>
	);
};

export default ClaimPreview;
