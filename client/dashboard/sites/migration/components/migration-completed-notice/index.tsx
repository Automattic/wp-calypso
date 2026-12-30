import { domainsQuery, userPreferenceMutation, userPreferenceQuery } from '@automattic/api-queries';
import { invokeSurvicateEventOnce } from '@automattic/survicate';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { getCurrentDashboard } from '../../../../app/routing';
import Notice, { NoticeActionLinkButton } from '../../../../components/notice';
import { useSiteIsPreview } from '../../../../hooks/use-site-is-preview';
import {
	getAddSiteDomainUrl,
	getDomainConnectionSetupTemplateUrl,
} from '../../../../utils/domain-url';
import { redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import { isStaticSiteImport, isWordPressMigration } from '../../../../utils/site-status';
import type { Site } from '@automattic/api-core';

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
	const { completed_at } = site.site_migration;

	// Note: A dismissal only covers the migration it was made for, so a later migration into the site shows it again.
	if (
		! ( isWordPressMigration( site ) || isStaticSiteImport( site ) ) ||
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

	// 2) Then for 30 days afterwards, while the site still doesn't have its domain.
	if ( age < 30 * dayInSeconds && ! hasItsDomain( site ) ) {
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
	const trackingProps = { site_id: site.ID, migration_type: site.site_migration.type };

	// Each WordPress migration into the site asks once, whether the user waited for it or came back to it later.
	const completedAt = site.site_migration.completed_at;
	const isWordPress = isWordPressMigration( site );
	useEffect( () => {
		if ( isWordPress ) {
			invokeSurvicateEventOnce( 'migrationCompleted', `${ site.ID }:${ completedAt }` );
		}
	}, [ isWordPress, site.ID, completedAt ] );

	const connectableDomain = getConnectableDomain( site );

	// Once the domain is on the site, the use-my-domain flow has nothing left to choose.
	const { data: isConnectableDomainOnSite } = useQuery( {
		...domainsQuery(),
		select: ( domains ) =>
			domains.some(
				( domain ) => domain.domain === connectableDomain && domain.blog_id === site.ID
			),
	} );

	// Until this answers, a preview would read as a Free site and get the domain notice.
	const { isLoading: isLoadingPreview, expiresAt } = useSiteIsPreview( site );

	if ( isDismissed || isLoadingPreview ) {
		return null;
	}

	const dismiss = () => {
		setIsDismissed( true );
		updateDismissed( completedAt ?? undefined );
	};

	// A preview's Overview walks its owner through what's next, so this only confirms the copy.
	if ( expiresAt ) {
		const { source_domain } = site.site_migration;
		return (
			<Notice variant="success" title={ __( 'Copy complete' ) } onClose={ dismiss }>
				{ source_domain
					? sprintf(
							/* translators: %s: the domain of the site that was copied, e.g. example.com. */
							__( 'We’ve copied %s to this new preview site.' ),
							source_domain
						)
					: __( 'We’ve copied your site to this new preview site.' ) }
			</Notice>
		);
	}

	const hasDomain = hasItsDomain( site );

	const domainConnectionSetupUrl = getDomainConnectionSetupTemplateUrl();

	let connectDomainUrl;
	if ( ! connectableDomain ) {
		connectDomainUrl = getAddSiteDomainUrl( site.slug );
	} else if ( isConnectableDomainOnSite && domainConnectionSetupUrl ) {
		connectDomainUrl = domainConnectionSetupUrl.replace( '%s', connectableDomain );
	} else {
		connectDomainUrl = addQueryArgs( wpcomLink( '/setup/domain/use-my-domain' ), {
			initialQuery: connectableDomain,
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
			onClose={ dismiss }
			actions={
				<>
					{ ! hasDomain && (
						<NoticeActionLinkButton
							variant="solid"
							href={ connectDomainUrl }
							onClick={ () =>
								recordTracksEvent(
									'calypso_dashboard_migration_completed_notice_connect_domain_click',
									trackingProps
								)
							}
						>
							{ connectableDomain ? __( 'Connect domain name' ) : __( 'Get a domain' ) }
						</NoticeActionLinkButton>
					) }
					<NoticeActionLinkButton
						variant="outline"
						href={ site.URL }
						openInNewTab
						rel="noopener noreferrer"
						onClick={ () =>
							recordTracksEvent(
								'calypso_dashboard_migration_completed_notice_view_site_click',
								trackingProps
							)
						}
					>
						{ __( 'View site' ) }
					</NoticeActionLinkButton>
				</>
			}
		>
			{ getReadyMessage( site.site_migration.source_domain, connectableDomain, hasDomain ) }
		</Notice>
	);
}

// What was copied, then the domain step: connecting the one it came from, or choosing one when it came from
// an address that can't be connected.
function getReadyMessage(
	sourceDomain: string | undefined,
	connectableDomain: string,
	hasDomain: boolean
) {
	if ( ! sourceDomain ) {
		return hasDomain
			? __( 'We’ve copied over your site.' )
			: __(
					'We’ve copied over your site. Choose a domain name so visitors can find this new site.'
				);
	}

	if ( hasDomain ) {
		/* translators: %s: the domain of the site that was migrated, e.g. example.com. */
		return sprintf( __( 'We’ve copied over %s.' ), sourceDomain );
	}

	return connectableDomain
		? sprintf(
				/* translators: %s: the domain of the site that was migrated, e.g. example.com. */
				__( 'We’ve copied over %s. Connect your domain name so visitors find the new site.' ),
				sourceDomain
			)
		: sprintf(
				/* translators: %s: the domain of the site that was migrated, e.g. a site builder's address like name.wixsite.com. */
				__( 'We’ve copied over %s. Choose a domain name so visitors can find this new site.' ),
				sourceDomain
			);
}

// The domain the notice offers to connect, or '' to offer getting one.
function getConnectableDomain( site: Site ) {
	const { source_domain, source_domain_connectable } = site.site_migration;
	return source_domain_connectable === false
		? ''
		: ( source_domain ?? '' ).toLowerCase().replace( /^www\./, '' );
}

// Whether the site has the domain the notice would offer: the connectable source domain as its primary, or
// else any domain of its own.
function hasItsDomain( site: Site ) {
	const connectableDomain = getConnectableDomain( site );
	return connectableDomain
		? getPrimaryDomain( site ) === connectableDomain
		: Boolean( site.options?.is_mapped_domain );
}

// The site's primary domain the way `/sites` reports `source_domain`: the host, without a leading www.
function getPrimaryDomain( site: Site ) {
	try {
		return new URL( site.URL ).hostname.replace( /^www\./, '' );
	} catch {
		return '';
	}
}
