import { siteBySlugQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { domainTransferToOtherSiteRoute } from '../../../../app-dotcom/routes/domains/domain/transfer/other-site/route';
import { siteRoute } from '../../../../app-dotcom/routes/sites/site/route';
import RouterLink from '../../../../components/router-link';
import SiteIcon from '../../../../components/site-icon';
import { Text } from '../../../../components/text';
import type { DomainSummary } from '@automattic/api-core';

export const DomainSiteField = ( { domain, value }: { domain: DomainSummary; value: string } ) => {
	const { data: site } = useQuery( {
		...siteBySlugQuery( domain.site_slug ),
		staleTime: 60_000,
	} );

	if ( domain.is_domain_only_site ) {
		return (
			<RouterLink
				to={ domainTransferToOtherSiteRoute.fullPath }
				params={ { domainName: domain.domain } }
			>
				{ __( 'Attach site' ) }
			</RouterLink>
		);
	}

	return (
		<Stack gap="sm" align="center" justify="flex-start">
			{ site && <SiteIcon size={ 16 } site={ site } /> }
			<Link
				to={ siteRoute.fullPath }
				params={ { siteSlug: domain?.site_slug } }
				style={ {
					textDecoration: 'none',
					// eslint-disable-next-line @wordpress/no-ds-tokens -- TODO: Move to the stylesheet.
					color: 'var( --wpds-color-foreground-content-neutral )',
				} }
			>
				<Text title={ value } style={ { whiteSpace: 'nowrap' } }>
					{ value.length > 32 ? `${ value.slice( 0, 32 ) }…` : value }
				</Text>
			</Link>
		</Stack>
	);
};
