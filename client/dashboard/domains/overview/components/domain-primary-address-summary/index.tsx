import { DomainSubtype } from '@automattic/api-core';
import { siteByIdQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { useAuth } from '../../../../app/auth';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import SummaryButton from '../../../../components/summary-button';
import { canUserSetPrimaryDomain } from '../../../../utils/domain';
import { getSiteDisplayUrl, getSitePlanUpgradeUrl } from '../../../../utils/site-url';
import type { Domain } from '@automattic/api-core';

const primaryAddressTypes: DomainSubtype[] = [
	DomainSubtype.DOMAIN_REGISTRATION,
	DomainSubtype.DOMAIN_CONNECTION,
];

export default function DomainPrimaryAddressSummary( {
	domain,
	isDisabled,
	onClick,
}: {
	domain: Domain;
	isDisabled?: boolean;
	onClick?: ( state: 'primary' | 'upgrade' | 'change' ) => void;
} ) {
	const { user } = useAuth();
	const { data: site } = useQuery( {
		...siteByIdQuery( domain.blog_id ),
		enabled: ! domain.is_domain_only_site,
	} );

	if (
		! site ||
		domain.is_domain_only_site ||
		! primaryAddressTypes.includes( domain.subtype.id )
	) {
		return null;
	}

	const title = __( 'Primary site address' );

	if ( domain.primary_domain ) {
		return (
			<RouterLinkSummaryButton
				to={ `/sites/${ site.slug }/domains` }
				title={ title }
				badges={ [ { text: __( 'Primary' ), intent: 'stable' } ] }
				density="medium"
				disabled={ isDisabled }
				onClick={ () => onClick?.( 'primary' ) }
			/>
		);
	}

	const redirectsBadge = {
		// translators: %s is the site address that visitors to this domain are sent to, e.g. example.wordpress.com.
		text: sprintf( __( 'Redirects to %s' ), getSiteDisplayUrl( site ) ),
	};

	if ( ! canUserSetPrimaryDomain( site, user ) ) {
		return (
			<SummaryButton
				href={ getSitePlanUpgradeUrl( site ) }
				title={ title }
				badges={ [
					{ ...redirectsBadge, intent: 'warning' },
					{ text: __( 'Upgrade to make primary' ) },
				] }
				density="medium"
				disabled={ isDisabled }
				onClick={ () => onClick?.( 'upgrade' ) }
			/>
		);
	}

	return (
		<RouterLinkSummaryButton
			to={ `/sites/${ site.slug }/domains` }
			title={ title }
			badges={ [ redirectsBadge ] }
			density="medium"
			disabled={ isDisabled }
			onClick={ () => onClick?.( 'change' ) }
		/>
	);
}
