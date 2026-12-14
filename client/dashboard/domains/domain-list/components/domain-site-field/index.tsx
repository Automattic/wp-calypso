import { siteBySlugQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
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
		<HStack spacing={ 2 } alignment="left">
			{ site && <SiteIcon size={ 16 } site={ site } /> }
			<Link
				to={ siteRoute.fullPath }
				params={ { siteSlug: domain?.site_slug } }
				style={ { textDecoration: 'none' } }
			>
				<Text
					title={ value }
					ellipsizeMode="tail"
					limit={ 32 }
					truncate
					style={ { whiteSpace: 'nowrap' } }
				>
					{ value }
				</Text>
			</Link>
		</HStack>
	);
};
