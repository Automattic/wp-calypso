import { DomainSubtype } from '@automattic/api-core';
import { siteByIdQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { useAuth } from '../../../../app/auth';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import SummaryButton from '../../../../components/summary-button';
import { canUserSetPrimaryDomain } from '../../../../utils/domain';
import { canManageSite } from '../../../../utils/site-permissions';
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
		! canManageSite( site ) ||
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

	// A Site Redirect blocks primary domain changes, so neither the change nor the upgrade can help.
	if ( site.options?.is_redirect ) {
		return null;
	}

	// translators: %s is the site address that visitors to this domain are sent to, e.g. example.wordpress.com.
	const redirectsText = sprintf( __( 'Redirects to %s' ), getSiteDisplayUrl( site ) );
	// A domain that does not point to WordPress.com does not redirect to the site address.
	const showRedirect = domain.points_to_wpcom;

	if ( ! canUserSetPrimaryDomain( site, user ) ) {
		return (
			<SummaryButton
				href={ getSitePlanUpgradeUrl( site ) }
				title={ title }
				badges={ [
					...( showRedirect ? [ { text: redirectsText, intent: 'medium' as const } ] : [] ),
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
			badges={ showRedirect ? [ { text: redirectsText } ] : [] }
			density="medium"
			disabled={ isDisabled }
			onClick={ () => onClick?.( 'change' ) }
		/>
	);
}
