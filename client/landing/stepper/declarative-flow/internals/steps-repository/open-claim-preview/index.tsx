import { openPreviewSite } from '@automattic/api-core';
import { browserLocation } from '@automattic/calypso-url';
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
import type { Step as StepType } from '../../types';

/** A preview that isn't taken from the ready-made ones needs about a minute before it can be shown. */
const RETRY_DELAY_MS = 3000;
const MAX_ATTEMPTS = 40;

type Outcome =
	| { status: 'opened'; previewUrl: string }
	/** The browser refused the cookie, so the site's own link can't keep it: this tab has to. */
	| { status: 'cookie_blocked'; previewUrl: string }
	| { status: 'not_found' }
	| { status: 'still_setting_up' };

const isNotFound = ( error: unknown ) =>
	( error as { code?: string } | null )?.code === 'preview_site_not_found';

async function isCookieSaved( blogId: number ): Promise< boolean > {
	try {
		await openPreviewSite( blogId );
		return true;
	} catch ( error ) {
		// Any other failure says nothing about the cookie, so don't hold the person here.
		return ! isNotFound( error );
	}
}

async function openClaimLink( isCurrent: () => boolean ): Promise< Outcome | null > {
	const blogId = getClaimBlogId();

	if ( ! blogId ) {
		return { status: 'not_found' };
	}

	const claimSecret = getClaimSecret( blogId );

	const opened = await pollUntil< { previewUrl: string } | { status: 'not_found' } | null >(
		async () => {
			if ( ! isCurrent() ) {
				return null;
			}
			try {
				const { preview_url: previewUrl } = await openPreviewSite( blogId, claimSecret );
				return previewUrl ? { previewUrl } : undefined;
			} catch ( error ) {
				return isNotFound( error ) ? { status: 'not_found' } : undefined;
			}
		},
		{ maxAttempts: MAX_ATTEMPTS, intervalMs: RETRY_DELAY_MS }
	).catch( (): Outcome => ( { status: 'still_setting_up' } ) );

	if ( ! opened || 'status' in opened ) {
		return opened as Outcome | null;
	}

	if ( claimSecret && ! ( await isCookieSaved( blogId ) ) ) {
		return { status: 'cookie_blocked', previewUrl: opened.previewUrl };
	}

	clearClaimSecret( blogId );
	return { status: 'opened', previewUrl: opened.previewUrl };
}

/**
 * Where a claim link lands: saves its secret in this browser and sends the person to their site,
 * with no account. The badge there is where they choose to keep it.
 */
const OpenClaimPreview: StepType = function OpenClaimPreview() {
	const { __ } = useI18n();
	const [ outcome, setOutcome ] = useState< Outcome | null >( null );
	const runRef = useRef( 0 );

	const open = useCallback( async () => {
		runRef.current += 1;
		const run = runRef.current;
		const isCurrent = () => run === runRef.current;
		const result = await openClaimLink( isCurrent );

		if ( ! result || ! isCurrent() ) {
			return;
		}

		recordTracksEvent( 'calypso_claim_preview_open', { result: result.status } );

		if ( result.status === 'opened' ) {
			browserLocation.replace( result.previewUrl );
			return;
		}
		setOutcome( result );
	}, [] );

	useEffect( () => {
		open();
		return () => {
			runRef.current += 1;
		};
	}, [ open ] );

	if ( ! outcome || outcome.status === 'opened' ) {
		return <Step.Loading title={ __( 'Opening your site…' ) } />;
	}

	const screens = {
		cookie_blocked: {
			heading: __( 'Your site is ready' ),
			subText: __( 'Take a look around, then come back to this tab to keep it.' ),
		},
		not_found: {
			heading: __( 'This link can’t be used' ),
			subText: __(
				'It was already used, or the preview it points to has been taken down. If you kept this site earlier, it is in your account under Sites.'
			),
		},
		still_setting_up: {
			heading: __( 'Your site is still being set up' ),
			subText: __( 'It is taking longer than usual. Nothing is lost: try again in a moment.' ),
		},
	};
	const screen = screens[ outcome.status ];

	return (
		<>
			<DocumentHead title={ screen.heading } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				heading={ <Step.Heading text={ screen.heading } subText={ screen.subText } /> }
			>
				<HStack justify="center" wrap>
					{ outcome.status === 'cookie_blocked' && (
						<>
							<Button
								__next40pxDefaultSize
								variant="primary"
								href={ `/setup/claim-preview?site=${ getClaimBlogId() }` }
							>
								{ __( 'Keep this site' ) }
							</Button>
							<Button
								__next40pxDefaultSize
								variant="secondary"
								href={ outcome.previewUrl }
								target="_blank"
							>
								{ __( 'View site' ) }
							</Button>
						</>
					) }
					{ outcome.status === 'not_found' && (
						<Button __next40pxDefaultSize variant="primary" href="/setup/onboarding">
							{ __( 'Build a new site' ) }
						</Button>
					) }
					{ outcome.status === 'still_setting_up' && (
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ () => {
								setOutcome( null );
								open();
							} }
						>
							{ __( 'Try again' ) }
						</Button>
					) }
				</HStack>
			</Step.CenteredColumnLayout>
		</>
	);
};

export default OpenClaimPreview;
