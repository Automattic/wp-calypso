import { Domain } from '@automattic/api-core';
import { siteByIdQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { getTransientQueryParamsAtPathname } from '../../../../app/transient-query-params';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import SiteIcon from '../../../../components/site-icon';
import SummaryItem from '../../../../components/summary-item';
import { Text } from '../../../../components/text';
import { getSiteDisplayName } from '../../../../utils/site-name';
import { canManageSite } from '../../../../utils/site-permissions';

export default function DomainSiteSettingsSummary( {
	domain,
	onClick,
}: {
	domain: Domain;
	onClick?: () => void;
} ) {
	const { data: site } = useQuery( siteByIdQuery( domain.blog_id ) );
	const { back_to: backToParam } = useSearch( { strict: false } ) as { back_to?: string };
	// The sidebar remembers `back_to` while the user stays in the domain.
	const isFromSite = !! (
		backToParam ?? getTransientQueryParamsAtPathname( `/domains/${ domain.domain }` )?.back_to
	);

	const shouldShowAttachSite =
		domain.is_domain_only_site &&
		! domain.is_gravatar_restricted_domain &&
		domain.can_transfer_to_other_site;

	if ( shouldShowAttachSite ) {
		return (
			<RouterLinkSummaryButton
				to={ `/domains/${ domain.domain }/transfer/other-site` }
				title={ __( 'Site' ) }
				badges={ [ { text: __( 'No site attached' ) } ] }
				density="medium"
				onClick={ onClick }
			/>
		);
	}

	const siteSummary = site ? (
		<HStack as="span" spacing={ 2 } expanded={ false }>
			<SiteIcon site={ site } size={ 16 } />
			<Text weight={ 400 }>{ getSiteDisplayName( site ) }</Text>
		</HStack>
	) : undefined;

	// Coming from the site, a link back to it would be circular. A domain-only site has no site
	// overview worth visiting, and the site route rejects sites the user can't manage here, such
	// as a P2 or one where they aren't an administrator.
	if ( isFromSite || domain.is_domain_only_site || ! site || ! canManageSite( site ) ) {
		return <SummaryItem title={ __( 'Site' ) } suffix={ siteSummary } density="medium" />;
	}

	return (
		<RouterLinkSummaryButton
			to={ `/sites/${ site.slug }` }
			title={ __( 'Site' ) }
			suffix={ siteSummary }
			density="medium"
			onClick={ onClick }
		/>
	);
}
