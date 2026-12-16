import { recordTracksEvent } from '@automattic/calypso-analytics';
import { Step } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { TryThemeLoading } from './loading';
import type { AnonymousTryThemePreview } from 'calypso/landing/stepper/utils/try-theme';

import './style.scss';

/** What every try-theme event carries. */
export interface TryThemeEventProps {
	theme: string;
	style_variation?: string;
	attempt?: number;
	logged_in: boolean;
}

/**
 * How long after the preview is made to frame it. WordPress.com puts the theme on a ready preview
 * a few seconds after making it, and a visitor who isn't signed in can't ask when that's done.
 */
export const THEME_SETTLE_MS = 10000;

/**
 * The preview made for a visitor who isn't signed in, framed, with a way to keep it: the claim
 * flow, where they sign up or log in.
 */
export function TryThemePreview( {
	preview,
	theme,
	readyFrom = null,
	eventProps = { theme, logged_in: false },
	themeName,
	screenshot,
	variationPreviewUrl,
}: {
	preview: AnonymousTryThemePreview;
	theme: string;
	/** The theme's display name, when known. */
	themeName?: string;
	/** The theme's screenshot URL, when known. */
	screenshot?: string;
	/** A preview of the theme in the style variation asked for, when there is one. */
	variationPreviewUrl?: string;
	/** When the visitor started on this preview, if it was made just now: then it is recorded ready. */
	readyFrom?: number | null;
	/** The flow's props for every event: theme, style variation, attempt and logged_in. */
	eventProps?: TryThemeEventProps;
} ) {
	const { __ } = useI18n();
	const [ settled, setSettled ] = useState(
		() => Date.now() - preview.createdAt >= THEME_SETTLE_MS
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_theme_try_preview_view', {
			...eventProps,
			blog_id: preview.blogId,
			status: preview.status,
		} );
		if ( settled ) {
			return;
		}
		const timer = setTimeout(
			() => setSettled( true ),
			Math.max( 0, THEME_SETTLE_MS - ( Date.now() - preview.createdAt ) )
		);
		return () => clearTimeout( timer );
		// eslint-disable-next-line react-hooks/exhaustive-deps -- Once per preview.
	}, [ preview.blogId ] );

	// Ready once the visitor sees the preview with the theme on, timed from when they started.
	const isShown = !! preview.previewUrl && settled;
	useEffect( () => {
		if ( ! isShown || readyFrom === null ) {
			return;
		}
		recordTracksEvent( 'calypso_theme_try_ready', {
			...eventProps,
			blog_id: preview.blogId,
			ms_to_ready: Date.now() - readyFrom,
		} );
		// eslint-disable-next-line react-hooks/exhaustive-deps -- Once per preview.
	}, [ isShown, preview.blogId ] );

	if ( preview.previewUrl && ! settled ) {
		return (
			<TryThemeLoading
				stage="theme"
				themeName={ themeName }
				screenshot={ screenshot }
				variationPreviewUrl={ variationPreviewUrl }
				isLoggedIn={ false }
			/>
		);
	}

	const keep = (
		<Button
			variant="primary"
			href={ preview.claimUrl }
			onClick={ () =>
				recordTracksEvent( 'calypso_theme_try_keep_click', {
					...eventProps,
					blog_id: preview.blogId,
				} )
			}
		>
			{ __( 'Keep this site' ) }
		</Button>
	);

	return (
		<>
			<DocumentHead title={ __( 'Your site' ) } />
			<Step.WideLayout
				className="try-theme-preview"
				topBar={
					<Step.TopBar
						rightElement={
							<HStack spacing={ 4 } expanded={ false }>
								<span className="try-theme-preview__badge">{ __( 'Preview · not saved' ) }</span>
								{ keep }
							</HStack>
						}
					/>
				}
			>
				{ /*
				 * The frame is sandboxed so the preview's scripts can't navigate this page. Popups are
				 * allowed, unsandboxed, for the site's own "Keep this site" link, which opens the claim
				 * in a new tab; same-origin keeps the site working as it would on its own host, which
				 * is never this one (toFramablePreviewUrl()).
				 */ }
				{ preview.previewUrl ? (
					<iframe
						className="try-theme-preview__frame"
						title={ __( 'Your site preview' ) }
						sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
						src={ addQueryArgs( preview.previewUrl, {
							iframe: true,
							hide_banners: true,
							preview: true,
							// Only the page the share link names skips "Coming soon" for certain.
							do_preview_no_interactions: true,
						} ) }
					/>
				) : (
					<Step.Heading
						text={ __( 'Your site is being set up' ) }
						subText={ __( 'Keep it now, and see it with this theme once it’s ready.' ) }
					/>
				) }
			</Step.WideLayout>
		</>
	);
}
