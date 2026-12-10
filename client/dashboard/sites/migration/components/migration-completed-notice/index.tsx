import { domainsQuery, userPreferenceMutation, userPreferenceQuery } from '@automattic/api-queries';
import { invokeSurvicateEventOnce } from '@automattic/survicate';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { getCurrentDashboard } from '../../../../app/routing';
import Notice, { NoticeActionLinkButton } from '../../../../components/notice';
import { getDomainConnectionSetupTemplateUrl } from '../../../../utils/domain-url';
import { isDashboardBackport } from '../../../../utils/is-dashboard-backport';
import { redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import { isWordPressMigration } from '../../../../utils/site-status';
import { useSiteIsPreview } from '../../../hooks/use-site-is-preview';
import { getPreviewPlansUrl } from '../../../utils/wow-funnel';
import type { Site } from '@automattic/api-core';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export interface MigrationCompletedSearch {
	/** Set by the migration page when it hands over to the Overview. */
	migration?: 'completed';
}

/**
 * Whether we should show the migration completed notice for a site.
 */
export function useShouldShowMigrationCompletedNotice( site: Site ) {
	const { data: dismissedCompletedAt } = useSuspenseQuery(
		userPreferenceQuery( `site-migration-completed-notice-dismissed-${ site.ID }` )
	);
	const { source_domain, completed_at } = site.site_migration;

	// Note: A dismissal only covers the migration it was made for, so a later migration into the site shows it again.
	if (
		! isWordPressMigration( site ) ||
		! source_domain ||
		! completed_at ||
		dismissedCompletedAt === completed_at
	) {
		return false;
	}

	// 1) Always for the first day, so users landing into the overview for the first time will see it.
	const dayInSeconds = 24 * 60 * 60;
	const age = Date.now() / 1000 - completed_at;
	if ( age < dayInSeconds ) {
		return true;
	}

	// 2) Then for 30 days afterwards, while the source domain still isn't the primary domain.
	const isSourceDomainPrimary = getPrimaryDomain( site ) === source_domain;
	if ( age < 30 * dayInSeconds && ! isSourceDomainPrimary ) {
		return true;
	}

	return false;
}

export function MigrationCompletedNotice( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const { mutate: updateDismissed } = useMutation(
		userPreferenceMutation( `site-migration-completed-notice-dismissed-${ site.ID }` )
	);
	const [ isDismissed, setIsDismissed ] = useState( false );

	// Each migration into the site asks once, whether the user waited for it or came back to it later.
	const completedAt = site.site_migration.completed_at;
	useEffect(
		() => invokeSurvicateEventOnce( 'migrationCompleted', `${ site.ID }:${ completedAt }` ),
		[ site.ID, completedAt ]
	);

	const sourceDomain = site.site_migration.source_domain ?? '';

	// Once the domain is on the site, the use-my-domain flow has nothing left to choose.
	const { data: isSourceDomainOnSite } = useQuery( {
		...domainsQuery(),
		select: ( domains ) =>
			domains.some( ( domain ) => domain.domain === sourceDomain && domain.blog_id === site.ID ),
	} );

	// Until this answers, a preview would read as a Free site and get the domain notice.
	const { isLoading: isLoadingPreview, expiresAt, shareUrl } = useSiteIsPreview( site );

	if ( isDismissed || isLoadingPreview ) {
		return null;
	}

	// Prioritize showing the preview notice. They need to buy a plan before we bother them about the domain.
	if ( expiresAt ) {
		return <PreviewReadyNotice site={ site } expiresAt={ expiresAt } shareUrl={ shareUrl } />;
	}

	const isSourceDomainPrimary = getPrimaryDomain( site ) === sourceDomain;

	const domainConnectionSetupUrl = getDomainConnectionSetupTemplateUrl();

	let connectDomainUrl;
	if ( isSourceDomainOnSite && isDashboardBackport() ) {
		connectDomainUrl = `/domains/mapping/${ site.slug }/setup/${ sourceDomain }`;
	} else if ( isSourceDomainOnSite && domainConnectionSetupUrl ) {
		connectDomainUrl = domainConnectionSetupUrl.replace( '%s', sourceDomain );
	} else {
		connectDomainUrl = addQueryArgs( wpcomLink( '/setup/domain/use-my-domain' ), {
			initialQuery: sourceDomain,
			step: 'transfer-or-connect',
			siteSlug: site.slug,
			domainConnectionSetupUrl,
			dashboard: getCurrentDashboard(),
			back_to: redirectToDashboardLink(),
		} );
	}

	return (
		<Notice
			variant="success"
			title={ __( 'Your site is ready' ) }
			onClose={ () => {
				recordTracksEvent( 'calypso_dashboard_wordpress_migration_completed_notice_dismiss', {
					site_id: site.ID,
				} );
				setIsDismissed( true );
				updateDismissed( site.site_migration.completed_at ?? undefined );
			} }
			actions={
				<>
					{ ! isSourceDomainPrimary && (
						<NoticeActionLinkButton
							variant="solid"
							href={ connectDomainUrl }
							onClick={ () =>
								recordTracksEvent(
									'calypso_dashboard_wordpress_migration_completed_notice_connect_domain_click',
									{ site_id: site.ID }
								)
							}
						>
							{ __( 'Connect domain name' ) }
						</NoticeActionLinkButton>
					) }
					<NoticeActionLinkButton
						variant="outline"
						href={ site.URL }
						openInNewTab
						rel="noopener noreferrer"
						onClick={ () =>
							recordTracksEvent(
								'calypso_dashboard_wordpress_migration_completed_notice_view_site_click',
								{ site_id: site.ID }
							)
						}
					>
						{ __( 'View site' ) }
					</NoticeActionLinkButton>
				</>
			}
		>
			{ isSourceDomainPrimary
				? sprintf(
						/* translators: %s: the domain of the site that was migrated, e.g. example.com. */
						__( '%s is copied and running on WordPress.com.' ),
						sourceDomain
					)
				: sprintf(
						/* translators: %s: the domain of the site that was migrated, e.g. example.com. */
						__( 'Connect %s so visitors land here.' ),
						sourceDomain
					) }
		</Notice>
	);
}

function PreviewReadyNotice( {
	site,
	expiresAt,
	shareUrl,
}: {
	site: Site;
	expiresAt: Date;
	shareUrl?: string;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const msLeft = expiresAt.getTime() - Date.now();
	const daysLeft = Math.ceil( msLeft / DAY_IN_MS );

	return (
		<Notice
			variant={ msLeft < 3 * DAY_IN_MS ? 'warning' : 'success' }
			title={ __( 'Your site preview is ready, only you can see it.' ) }
			actions={
				<>
					<NoticeActionLinkButton
						variant="solid"
						href={ getPreviewPlansUrl( site ) }
						onClick={ () =>
							recordTracksEvent(
								'calypso_dashboard_wordpress_migration_completed_notice_choose_plan_click',
								{ site_id: site.ID }
							)
						}
					>
						{ __( 'Choose a plan' ) }
					</NoticeActionLinkButton>
					<NoticeActionLinkButton
						variant="outline"
						// The share link takes the owner past Coming Soon without a login on the site.
						href={ shareUrl || site.URL }
						openInNewTab
						rel="noopener noreferrer"
						onClick={ () =>
							recordTracksEvent(
								'calypso_dashboard_wordpress_migration_completed_notice_view_site_click',
								{ site_id: site.ID, is_preview: true }
							)
						}
					>
						{ __( 'View site' ) }
					</NoticeActionLinkButton>
				</>
			}
		>
			{ daysLeft > 1
				? sprintf(
						/* translators: %d: the number of days until the preview site is deleted. */
						_n(
							'Choose a plan to keep this site and enable launching it. This preview site will be deleted in %d day without a purchased plan.',
							'Choose a plan to keep this site and enable launching it. This preview site will be deleted in %d days without a purchased plan.',
							daysLeft
						),
						daysLeft
					)
				: __(
						'Choose a plan to keep this site and enable launching it. This preview site will be deleted in less than a day unless a plan is purchased.'
					) }
		</Notice>
	);
}

// The site's primary domain the way `/sites` reports `source_domain`: the host, without a leading www.
function getPrimaryDomain( site: Site ) {
	try {
		return new URL( site.URL ).hostname.replace( /^www\./, '' );
	} catch {
		return '';
	}
}
