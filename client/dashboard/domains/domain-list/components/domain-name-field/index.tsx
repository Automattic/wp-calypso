import { DomainStatus, DomainSubtype } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { Link, useMatches } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { domainOverviewRoute } from '../../../../app-dotcom/routes/domains/domain/route';
import { domainTransferRoute } from '../../../../app-dotcom/routes/domains/domain/transfer/route';
import { siteDomainsRoute } from '../../../../app-dotcom/routes/sites/site/domains/route';
import { siteOverviewRoute } from '../../../../app-dotcom/routes/sites/site/route';
import { Infotip } from '../../../../components/infotip';
import { Text } from '../../../../components/text';
import { getDomainTypeLabel } from '../../../../utils/domain';
import { useIsDomainActivating } from '../../hooks/use-is-domain-activating';
import { textOverflowStyles } from '../../utils/text-overflow-styles';
import type { DomainSummary, Site } from '@automattic/api-core';

export function PrimaryDomainBadge() {
	return (
		<Infotip
			title={ __( 'Primary site address' ) }
			description={ __( 'The address people see when visiting your site.' ) }
		>
			<span
				style={ {
					...textOverflowStyles,
					color: 'var(--dashboard__foreground-color-success)',
					fontWeight: 'normal',
				} }
			>
				{ __( 'Primary site address' ) }
			</span>
		</Infotip>
	);
}

export function useDomainNameNote( domain: DomainSummary, isPrimaryBadgeShown?: boolean ) {
	const isActivating = useIsDomainActivating( domain );

	if ( isActivating ) {
		return __( 'Preparing your new domain name' );
	}
	// Being the primary address matters more here than how the domain came to the site.
	if (
		isPrimaryBadgeShown &&
		( domain.subtype.id === DomainSubtype.DOMAIN_REGISTRATION ||
			domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION )
	) {
		return null;
	}
	return getDomainTypeLabel( domain );
}

export const DomainNameField = ( {
	domain,
	site,
	value,
	showPrimaryDomainBadge,
	showWwwPrefix,
}: {
	domain: DomainSummary;
	site?: Site;
	value: string;
	showPrimaryDomainBadge?: boolean;
	showWwwPrefix?: boolean;
} ) => {
	const { recordTracksEvent } = useAnalytics();
	const matches = useMatches();
	const isPrimaryBadgeShown = !! showPrimaryDomainBadge && domain.primary_domain;
	const note = useDomainNameNote( domain, isPrimaryBadgeShown );

	const siteSlug = site?.slug ?? domain.site_slug;

	const href =
		domain.subtype.id === DomainSubtype.DOMAIN_TRANSFER &&
		domain.domain_status.id !== DomainStatus.TRANSFER_ERROR &&
		config.isEnabled( 'domain-transfer-redesign' )
			? domainTransferRoute.fullPath
			: domainOverviewRoute.fullPath;

	const name = (
		<span style={ { ...textOverflowStyles, fontWeight: 500 } }>
			{ /* Always mounted, even when empty, to dodge a Google Translate DOM crash (react/react#11538). */ }
			<Text variant="muted" weight="inherit">
				{ showWwwPrefix ? 'www.' : '' }
			</Text>
			{ value }
		</span>
	);
	// Outside the link, which can't hold the badge's button.
	const details = (
		<>
			{ isPrimaryBadgeShown && <PrimaryDomainBadge /> }
			{ note && (
				<Text variant="muted" style={ { ...textOverflowStyles, fontWeight: 'normal' } }>
					{ note }
				</Text>
			) }
		</>
	);

	if ( ! domain.subscription_id ) {
		return (
			<Stack direction="column">
				{ name }
				{ details }
			</Stack>
		);
	}

	const currentRoute = matches[ matches.length - 1 ];

	const searchParams = () => {
		if ( currentRoute.fullPath === siteDomainsRoute.fullPath ) {
			return { back_to: 'site-domains' };
		}
		if ( currentRoute.fullPath === siteOverviewRoute.fullPath ) {
			return { back_to: 'site-overview' };
		}
		return undefined;
	};

	return (
		<Stack direction="column">
			<Link
				to={ href }
				params={ { siteSlug, domainName: domain.domain } }
				search={ searchParams() }
				onClick={ () =>
					recordTracksEvent( 'calypso_dashboard_domains_domain_name_clicked', {
						domain: domain.domain,
						site_id: domain.blog_id,
					} )
				}
			>
				{ name }
			</Link>
			{ details }
		</Stack>
	);
};
