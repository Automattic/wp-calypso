import { getStaticSiteImportHost } from '@automattic/api-core';
import { useSearch } from '@tanstack/react-router';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useHelpCenter } from '../../../../app/help-center';
import { getCurrentDashboard } from '../../../../app/routing';
import Notice, { NoticeActionButton, NoticeActionLinkButton } from '../../../../components/notice';
import { getAddSiteDomainUrl } from '../../../../utils/domain-url';
import { redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import { getPreviewPlansUrl } from '../../../utils/wow-funnel';
import { useMoveHandoff } from '../../hooks/use-move-handoff';
import { getHandoffErrorMessage, withJetpackSso } from '../../utils';
import type { StaticSiteImportSearch } from '../../types';
import type { Site } from '@automattic/api-core';
import type { StaticSiteImport } from '@automattic/api-queries';

/**
 * What the ready notice says about the moved site: live, or kept hidden until its owner launches it.
 * @param sourceHost The domain of the site that was moved, or empty when the move named none.
 * @param isHidden   Whether the site is Coming Soon or private.
 */
function getReadyMessage( sourceHost: string, isHidden: boolean ) {
	if ( isHidden ) {
		return sourceHost
			? sprintf(
					/* translators: %s: the domain of the site that was moved, e.g. example.com. */
					__( '%s is copied and running on WordPress.com. It stays private until you launch it.' ),
					sourceHost
				)
			: __(
					'Your site is copied and running on WordPress.com. It stays private until you launch it.'
				);
	}
	return sourceHost
		? sprintf(
				/* translators: %s: the domain of the site that was moved, e.g. example.com. */
				__(
					'%s is copied and live on WordPress.com. Its visitors see your old site until you connect your domain.'
				),
				sourceHost
			)
		: __(
				'Your site is copied and live on WordPress.com. Visitors see your old site until you connect your domain.'
			);
}

const HANDOFF_SUCCESS_MESSAGE = () =>
	__( 'Our team has your move. We’ll email you to finish moving your site.' );

/** Tops the regular overview once the move has finished or failed. */
export function StaticSiteImportNotice( {
	site,
	siteImport,
}: {
	site: Site;
	siteImport: StaticSiteImport;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { setShowHelpCenter } = useHelpCenter();
	const [ isDismissed, setIsDismissed ] = useState( false );
	const search = useSearch( { strict: false } ) as StaticSiteImportSearch;
	const { from, platform } = search;
	const { createSuccessNotice } = useDispatch( noticesStore );
	// The toast confirms the request as it lands; the line in the notice keeps saying so after.
	const { handoff, requestHandoff, canRequestHandoff } = useMoveHandoff( site, search, () =>
		createSuccessNotice( HANDOFF_SUCCESS_MESSAGE(), { type: 'snackbar' } )
	);
	const sourceHost = getStaticSiteImportHost( from );
	// What the move found that may need our team, already in the reader's language.
	const reviewNote = siteImport.session?.review_note;
	// Until the lookup answers, a preview would read as a bought site and get its notice.
	const isReady = siteImport.status === 'finished' && ! siteImport.isLookingUpPreview;
	const trackingProps = {
		site_id: site.ID,
		source_platform: platform,
	};

	// Counts notices shown, so clicks on its buttons can be read as a rate.
	const hasRecordedImpression = useRef( false );
	useEffect( () => {
		if ( ! isReady || hasRecordedImpression.current ) {
			return;
		}
		hasRecordedImpression.current = true;
		recordTracksEvent( 'calypso_dashboard_static_site_import_ready_notice_impression', {
			site_id: site.ID,
			source_platform: platform,
		} );
	}, [ isReady, recordTracksEvent, site.ID, platform ] );

	const recordClick = (
		action: 'connect_domain' | 'get_domain' | 'preview_site' | 'request_handoff' | 'choose_plan'
	) =>
		recordTracksEvent( 'calypso_dashboard_static_site_import_ready_notice_click', {
			...trackingProps,
			action,
		} );

	// A bought site is launched as its move finishes. One kept hidden lets in only visitors logged
	// in to the site itself, which the owner isn't until they first visit WP Admin, so it opens
	// through SSO to log them in on the way.
	const isHidden = site.is_coming_soon || site.is_private;
	const previewUrl =
		site.is_coming_soon && site.is_wpcom_atomic ? withJetpackSso( site.URL ) : site.URL;

	if ( siteImport.isRefused ) {
		return (
			<Notice
				variant="error"
				title={ __( 'We can’t import this site' ) }
				actions={
					<NoticeActionButton variant="minimal" onClick={ () => setShowHelpCenter( true ) }>
						{ __( 'Get help' ) }
					</NoticeActionButton>
				}
			>
				{ __( 'Its content isn’t allowed on WordPress.com.' ) }
			</Notice>
		);
	}

	// A failed move shows StaticSiteImportFailed in place of the progress card instead.
	if ( siteImport.status === 'failed' ) {
		return null;
	}

	if ( siteImport.status === 'stalled' ) {
		return (
			<Notice
				variant="warning"
				title={ __( 'Your move hasn’t started yet' ) }
				actions={
					<>
						<NoticeActionButton variant="solid" onClick={ siteImport.retry }>
							{ __( 'Try again' ) }
						</NoticeActionButton>
						<NoticeActionButton variant="outline" onClick={ () => setShowHelpCenter( true ) }>
							{ __( 'Contact us' ) }
						</NoticeActionButton>
					</>
				}
			>
				{ __( 'Something stopped it from starting. Nothing has changed on your current site.' ) }
			</Notice>
		);
	}

	if ( siteImport.status === 'unavailable' ) {
		return (
			<Notice variant="info" title={ __( 'We can’t show this move' ) }>
				{ __(
					'It may belong to another account. If you started it, make sure you’re logged in to that account.'
				) }
			</Notice>
		);
	}

	if ( ! isReady ) {
		return null;
	}

	// A preview has no plan to connect a domain with: keeping it is the next step.
	if ( siteImport.isPreview ) {
		return (
			<Notice
				variant="success"
				title={ __( 'Your preview is ready' ) }
				actions={
					<>
						<NoticeActionLinkButton
							variant="solid"
							href={ siteImport.previewUrl || previewUrl }
							openInNewTab
							rel="noopener noreferrer"
							onClick={ () => recordClick( 'preview_site' ) }
						>
							{ __( 'View site' ) }
						</NoticeActionLinkButton>
						<NoticeActionLinkButton
							variant="outline"
							href={ getPreviewPlansUrl( site ) }
							onClick={ () => recordClick( 'choose_plan' ) }
						>
							{ __( 'Choose a plan' ) }
						</NoticeActionLinkButton>
					</>
				}
			>
				{ sourceHost
					? sprintf(
							/* translators: %s: the domain of the site that was copied, e.g. example.com. */
							__( '%s is copied onto a preview site. Choose a plan to keep it.' ),
							sourceHost
						)
					: __( 'Your site is copied onto a preview site. Choose a plan to keep it.' ) }
			</Notice>
		);
	}

	// The server names a domain only when the customer owns it; otherwise they get one.
	const ownedDomain = siteImport.session?.connectable_domain ?? '';
	const domainUrl = ownedDomain
		? addQueryArgs( wpcomLink( '/setup/domain/use-my-domain' ), {
				initialQuery: ownedDomain,
				siteSlug: site.slug,
				dashboard: getCurrentDashboard(),
				back_to: redirectToDashboardLink(),
			} )
		: getAddSiteDomainUrl( site.slug );
	const domainLabel = ownedDomain
		? sprintf(
				/* translators: %s: the site's domain, e.g. example.com. */
				__( 'Connect %s' ),
				ownedDomain
			)
		: __( 'Get a domain' );

	return (
		<>
			{ ! isDismissed && (
				<Notice
					variant="success"
					title={ __( 'Your site is ready' ) }
					onClose={ () => {
						recordTracksEvent(
							'calypso_dashboard_static_site_import_ready_notice_dismiss',
							trackingProps
						);
						setIsDismissed( true );
					} }
					actions={
						<>
							<NoticeActionLinkButton
								variant="solid"
								href={ domainUrl }
								onClick={ () => recordClick( ownedDomain ? 'connect_domain' : 'get_domain' ) }
							>
								{ domainLabel }
							</NoticeActionLinkButton>
							<NoticeActionLinkButton
								variant="outline"
								href={ previewUrl }
								openInNewTab
								rel="noopener noreferrer"
								onClick={ () => recordClick( 'preview_site' ) }
							>
								{ __( 'View site' ) }
							</NoticeActionLinkButton>
							{ canRequestHandoff && (
								<NoticeActionButton
									variant="outline"
									loading={ handoff.isPending }
									disabled={ handoff.isPending }
									onClick={ () => {
										recordClick( 'request_handoff' );
										requestHandoff();
									} }
								>
									{ __( 'Something not right? Let our team fix it' ) }
								</NoticeActionButton>
							) }
						</>
					}
				>
					<VStack spacing={ 2 }>
						<span>{ getReadyMessage( sourceHost, isHidden ) }</span>
						{ reviewNote && <span>{ reviewNote }</span> }
						{ handoff.isError && <span>{ getHandoffErrorMessage( handoff.error ) }</span> }
						{ handoff.isSuccess && <span>{ HANDOFF_SUCCESS_MESSAGE() }</span> }
					</VStack>
				</Notice>
			) }
		</>
	);
}
