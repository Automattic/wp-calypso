import { anonymousPreviewGuestLinkQuery } from '@automattic/api-queries';
import { getUrlParts } from '@automattic/calypso-url';
import { useLocale } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import {
	Card,
	CardBody,
	ExternalLink,
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { addQueryArgs } from '@wordpress/url';
import { useEffect } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import {
	PREVIEW_LIFETIME_DAYS,
	getAnonymousPreview,
	toHttpsUrl,
} from 'calypso/landing/stepper/utils/anonymous-preview';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { Step as StepType } from '../../types';
import type { AnonymousPreview } from 'calypso/landing/stepper/utils/anonymous-preview';

import './style.scss';

export type AnonymousPreviewSubmits =
	/** The person wants the site: the flow opens the claim link. */
	| { action: 'keep'; claimUrl: string }
	/** This tab has no preview, such as after a reload, which forgets it: start again. */
	| { action: 'restart' };

function useRemovalDate( expiresAt: string | null | undefined ) {
	const locale = useLocale();
	if ( ! expiresAt ) {
		return null;
	}
	const date = new Date( expiresAt );
	if ( Number.isNaN( date.getTime() ) ) {
		return null;
	}
	return date.toLocaleDateString( locale, { month: 'long', day: 'numeric' } );
}

function SectionLabel( { children }: { children: string } ) {
	return (
		<Text size={ 12 } weight={ 600 } upperCase variant="muted">
			{ children }
		</Text>
	);
}

/**
 * The preview, framed through a single-use guest link, which shows the unlaunched site instead of
 * "Coming soon". While the preview sets up, the server answers "not ready" and the link is asked
 * for again until it is. Without a guest link, the share link is the fallback.
 */
function PreviewFrame( { preview }: { preview: AnonymousPreview } ) {
	const { __ } = useI18n();
	const { previewUrl } = preview;
	const guestLink = useQuery( anonymousPreviewGuestLinkQuery( preview.blogId ) );
	const frameUrl = guestLink.isError ? previewUrl : toHttpsUrl( guestLink.data?.guest_url );

	let placeholderText: string = __(
		'Your site is being set up. You can keep it now, and see it once it’s ready.'
	);
	if ( guestLink.isError ) {
		placeholderText = __( 'We couldn’t show your preview here. Please try again later.' );
	} else if ( preview.status === 'ready' ) {
		placeholderText = __( 'Opening your preview…' );
	}

	return (
		<figure className="anonymous-preview__window">
			<HStack className="anonymous-preview__window-bar" spacing={ 3 }>
				<span className="anonymous-preview__window-dots" aria-hidden="true">
					<span />
					<span />
					<span />
				</span>
				<span className="anonymous-preview__window-address">
					{ getUrlParts( preview.siteUrl || previewUrl || '' ).hostname }
				</span>
				{ previewUrl && <ExternalLink href={ previewUrl }>{ __( 'Open' ) }</ExternalLink> }
			</HStack>
			{ frameUrl ? (
				<iframe
					className="anonymous-preview__window-frame"
					title={ __( 'Your site preview' ) }
					src={ addQueryArgs( frameUrl, {
						iframe: true,
						hide_banners: true,
						preview: true,
						// Keep clicks out: other pages of an unlaunched site may still show "Coming soon"
						// in a frame, where browsers can drop the cookie that lets the visitor in.
						do_preview_no_interactions: true,
					} ) }
				/>
			) : (
				<VStack
					alignment="center"
					justify="center"
					className="anonymous-preview__window-placeholder"
				>
					<Text variant="muted">{ placeholderText }</Text>
				</VStack>
			) }
		</figure>
	);
}

/**
 * Screen 2 of the anonymous preview flow: the preview made from the prompt, marked as not saved,
 * with the date it's taken down and a way to keep it.
 */
const AnonymousPreviewStep: StepType< {
	submits: AnonymousPreviewSubmits;
} > = function AnonymousPreviewStep( { navigation } ) {
	const { __, _n } = useI18n();
	const remembered = getAnonymousPreview();
	const removalDate = useRemovalDate( remembered?.preview.expiresAt );

	useEffect( () => {
		if ( ! remembered ) {
			navigation.submit?.( { action: 'restart' } );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- Only on arrival.
	}, [] );

	if ( ! remembered ) {
		return null;
	}

	const { preview, prompt } = remembered;

	const keep = ( placement: 'top_bar' | 'sidebar' ) => {
		recordTracksEvent( 'calypso_anonymous_preview_keep_click', {
			blog_id: preview.blogId,
			placement,
		} );
		navigation.submit?.( { action: 'keep', claimUrl: preview.claimUrl } );
	};

	const removalText = removalDate
		? sprintf(
				/* translators: %s: a date, such as "December 16". */
				__( 'Taken down on %s unless you keep it' ),
				removalDate
			)
		: sprintf(
				/* translators: %d: a number of days. */
				_n(
					'Taken down in %d day unless you keep it',
					'Taken down in %d days unless you keep it',
					PREVIEW_LIFETIME_DAYS
				),
				PREVIEW_LIFETIME_DAYS
			);

	return (
		<>
			<DocumentHead title={ __( 'Your preview' ) } />
			<Step.WideLayout
				className="anonymous-preview"
				topBar={
					<Step.TopBar
						rightElement={
							<HStack spacing={ 4 } expanded={ false }>
								<span className="anonymous-preview__badge">{ __( 'Preview · not saved' ) }</span>
								<Step.PrimaryButton onClick={ () => keep( 'top_bar' ) }>
									{ __( 'Keep this site' ) }
								</Step.PrimaryButton>
							</HStack>
						}
					/>
				}
			>
				<div className="anonymous-preview__split">
					<VStack spacing={ 4 } className="anonymous-preview__aside">
						<Card>
							<CardBody>
								<VStack spacing={ 2 }>
									<SectionLabel>{ __( 'You asked for' ) }</SectionLabel>
									<Text>{ prompt }</Text>
								</VStack>
							</CardBody>
						</Card>
						<Card>
							<CardBody>
								<VStack spacing={ 3 } alignment="topLeft">
									<SectionLabel>
										{ preview.status === 'ready'
											? __( 'Your site is ready' )
											: __( 'Your site is being set up' ) }
									</SectionLabel>
									<Text>
										{ __( 'It starts empty. Keep it to add pages, pick a design and launch.' ) }
									</Text>
									<Text variant="muted">{ removalText }</Text>
									<Step.PrimaryButton onClick={ () => keep( 'sidebar' ) }>
										{ __( 'Keep this site' ) }
									</Step.PrimaryButton>
								</VStack>
							</CardBody>
						</Card>
					</VStack>
					<PreviewFrame preview={ preview } />
				</div>
			</Step.WideLayout>
		</>
	);
};

export default AnonymousPreviewStep;
