import { DomainSubtype } from '@automattic/api-core';
import { isAwaitingFirstCertificate, useDomainSslDetails } from './use-domain-ssl-details';
import type { DomainSummary } from '@automattic/api-core';

/**
 * A new registration is activating until its first SSL certificate is issued.
 */
export function useIsDomainActivating( domain: DomainSummary ) {
	const { data: sslDetails } = useDomainSslDetails( domain );

	return (
		domain.subtype.id === DomainSubtype.DOMAIN_REGISTRATION &&
		isAwaitingFirstCertificate( domain, sslDetails )
	);
}
