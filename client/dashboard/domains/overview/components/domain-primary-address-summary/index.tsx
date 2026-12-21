import { __ } from '@wordpress/i18n';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { Text } from '../../../../components/text';
import { useSiteAddressRedirect } from '../../hooks/use-site-address-redirect';
import type { Domain } from '@automattic/api-core';

export default function DomainPrimaryAddressSummary( {
	domain,
	isDisabled,
	onClick,
}: {
	domain: Domain;
	isDisabled?: boolean;
	onClick?: ( state: 'primary' | 'redirect' | 'forward' ) => void;
} ) {
	const siteAddress = useSiteAddressRedirect( domain );

	if ( ! siteAddress ) {
		return null;
	}

	const { site } = siteAddress;

	if ( siteAddress.type === 'primary' ) {
		return (
			<RouterLinkSummaryButton
				to={ `/sites/${ site.slug }/domains` }
				title={ __( 'Primary site address' ) }
				density="medium"
				disabled={ isDisabled }
				onClick={ () => onClick?.( 'primary' ) }
			/>
		);
	}

	return (
		<RouterLinkSummaryButton
			to={ `/sites/${ site.slug }/domains` }
			title={ siteAddress.type === 'forward' ? __( 'Forwards to' ) : __( 'Redirects to' ) }
			suffix={ <Text weight={ 400 }>{ siteAddress.destination }</Text> }
			density="medium"
			disabled={ isDisabled }
			onClick={ () => onClick?.( siteAddress.type ) }
		/>
	);
}
