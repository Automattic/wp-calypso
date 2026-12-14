import { useLocale } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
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
import { useEffect, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { getAnonymousPreview } from 'calypso/landing/stepper/utils/anonymous-preview';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { Step as StepType } from '../../types';
import type { AnonymousPreview } from 'calypso/landing/stepper/utils/anonymous-preview';

import './style.scss';

export type AnonymousPreviewSubmits =
	/** The person wants the site: the flow opens the claim link. */
	| { action: 'keep'; claimUrl: string }
	/** This tab has no preview, such as after a reload, which forgets it: start again. */
	| { action: 'restart' };

/** How long a preview that's still being set up waits before the frame loads it again. */
const SETTING_UP_RELOAD_MS = 15000;

const hostOf = ( url: string ) => {
	try {
		return new URL( url ).host;
	} catch {
		return url;
	}
};

function useRemovalDate( expiresAt: string ) {
	const locale = useLocale();
	const date = new Date( expiresAt );
	if ( Number.isNaN( date.getTime() ) ) {
		return null;
	}
	try {
		return date.toLocaleDateString( locale, { month: 'long', day: 'numeric' } );
	} catch {
		return date.toLocaleDateString( undefined, { month: 'long', day: 'numeric' } );
	}
}

/** The share link, framed: it shows the unlaunched site without signing in. */
function PreviewFrame( { preview }: { preview: AnonymousPreview } ) {
	const { __ } = useI18n();
	const [ reloads, setReloads ] = useState( 0 );

	// A preview that's still setting up can show a placeholder at first; load it again once.
	useEffect( () => {
		if ( preview.status !== 'setting_up' || reloads > 0 ) {
			return;
		}
		const timer = setTimeout( () => setReloads( 1 ), SETTING_UP_RELOAD_MS );
		return () => clearTimeout( timer );
	}, [ preview.status, reloads ] );

	const src = addQueryArgs( preview.previewUrl, {
		iframe: true,
		hide_banners: true,
		preview: true,
	} );

	return (
		<figure className="anonymous-preview__window">
			<HStack className="anonymous-preview__window-bar" spacing={ 3 }>
				<span className="anonymous-preview__window-dots" aria-hidden="true">
					<span />
					<span />
					<span />
				</span>
				<span className="anonymous-preview__window-address">
					{ hostOf( preview.siteUrl || preview.previewUrl ) }
				</span>
				<ExternalLink href={ preview.previewUrl }>{ __( 'Open' ) }</ExternalLink>
			</HStack>
			<iframe
				key={ reloads }
				className="anonymous-preview__window-frame"
				title={ __( 'Your site preview' ) }
				src={ src }
			/>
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
	const { __ } = useI18n();
	const remembered = getAnonymousPreview();
	const removalDate = useRemovalDate( remembered?.preview.expiresAt ?? '' );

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
		: __( 'Taken down soon unless you keep it' );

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
								<Text variant="muted" className="anonymous-preview__removal">
									{ removalText }
								</Text>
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
									<Text className="anonymous-preview__label">{ __( 'You asked for' ) }</Text>
									<Text>{ prompt }</Text>
								</VStack>
							</CardBody>
						</Card>
						<Card>
							<CardBody>
								<VStack spacing={ 3 } alignment="topLeft">
									<Text className="anonymous-preview__label">
										{ preview.status === 'ready'
											? __( 'Your site is ready' )
											: __( 'Your site is being set up' ) }
									</Text>
									<Text>
										{ __( 'It starts empty. Keep it to add pages, pick a design and launch.' ) }
									</Text>
									<Text variant="muted" className="anonymous-preview__removal-inline">
										{ removalText }
									</Text>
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
