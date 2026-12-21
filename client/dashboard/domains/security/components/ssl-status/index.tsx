import { DomainSubtype, DomainTransferStatus, type Domain } from '@automattic/api-core';
import { Badge } from '@wordpress/ui';
import RouterLink from '../../../../components/router-link';
import { isTldInMaintenance } from '../../../../utils/domain';
import { isCompletedTransferNotPointingToWpcom } from '../../../transfer/components/point-to-wpcom-notice';
import { useSslStatusLabels } from '../../hooks/use-ssl-status-labels';

export default function DomainOverviewSslStatus( { domain }: { domain: Domain } ) {
	const sslStatusLabels = useSslStatusLabels();

	if (
		! domain.ssl_status ||
		domain.subtype.id === DomainSubtype.DOMAIN_TRANSFER ||
		domain.transfer_status === DomainTransferStatus.PENDING_ASYNC
	) {
		return null;
	}

	// Other subtypes and pending registrations have no certificate to fix, and PointToWpcomNotice
	// already covers completed transfers that don't point here.
	const hasNoCertificateToFix =
		isCompletedTransferNotPointingToWpcom( domain ) ||
		( domain.subtype.id !== DomainSubtype.DOMAIN_CONNECTION &&
			domain.subtype.id !== DomainSubtype.DOMAIN_REGISTRATION ) ||
		domain.pending_registration ||
		domain.pending_registration_at_registry;

	if ( domain.expired ) {
		return hasNoCertificateToFix ? null : <Badge intent="high">{ sslStatusLabels.disabled }</Badge>;
	}

	// The security route rejects pending registrations, and Settings hides or disables its row for
	// other subtypes and during TLD maintenance.
	const linkToSecurity = ( badge: React.ReactElement ) =>
		hasNoCertificateToFix || isTldInMaintenance( domain ) ? (
			badge
		) : (
			<RouterLink to={ `/domains/${ domain.domain }/security` }>{ badge }</RouterLink>
		);

	if ( domain.ssl_status === 'active' ) {
		return linkToSecurity( <Badge intent="stable">{ sslStatusLabels.active }</Badge> );
	}

	if ( hasNoCertificateToFix ) {
		return null;
	}

	if ( domain.ssl_status === 'failed' ) {
		return linkToSecurity( <Badge intent="high">{ sslStatusLabels.failed }</Badge> );
	}

	if ( domain.ssl_status === 'newly_registered' || domain.ssl_status === 'pending' ) {
		return linkToSecurity( <Badge intent="low">{ sslStatusLabels.pending }</Badge> );
	}

	return <Badge intent="high">{ sslStatusLabels.disabled }</Badge>;
}
