import { DomainSubtype } from '@automattic/api-core';
import { domainForwardingQuery, siteByIdQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { useAuth } from '../../../../app/auth';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import SummaryButton from '../../../../components/summary-button';
import { canUserSetPrimaryDomain, isPrimaryDomainCandidate } from '../../../../utils/domain';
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
	const { data: forwards } = useQuery( {
		...domainForwardingQuery( domain.domain ),
		enabled: ! domain.is_domain_only_site && ! domain.primary_domain,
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

	// An ineligible domain cannot become primary, so neither the change nor the upgrade can help.
	if ( ! isPrimaryDomainCandidate( domain ) ) {
		return null;
	}

	// A forward of the whole domain takes priority over the redirect to the site address.
	const rootForward = forwards?.find(
		( forward ) =>
			! forward.subdomain && ! forward.source_path && forward.is_active !== false
	);
	let destinationText;
	if ( rootForward ) {
		// translators: %s is the host that a domain forward sends visitors to, e.g. example.org.
		destinationText = sprintf( __( 'Forwards to %s' ), rootForward.target_host );
	} else {
		// translators: %s is the site address that visitors to this domain are sent to, e.g. example.wordpress.com.
		destinationText = sprintf( __( 'Redirects to %s' ), getSiteDisplayUrl( site ) );
	}
	// A domain that does not point to WordPress.com does not redirect to the site address.
	const showDestination = domain.points_to_wpcom;

	if ( ! canUserSetPrimaryDomain( site, user ) ) {
		return (
			<SummaryButton
				href={ getSitePlanUpgradeUrl( site ) }
				title={ title }
				badges={ [
					...( showDestination ? [ { text: destinationText, intent: 'medium' as const } ] : [] ),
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
			badges={ showDestination ? [ { text: destinationText } ] : [] }
			density="medium"
			disabled={ isDisabled }
			onClick={ () => onClick?.( 'change' ) }
		/>
	);
}
