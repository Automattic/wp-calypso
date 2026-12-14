import { recordTracksEvent } from '@automattic/calypso-analytics';

/**
 * Records that a user was told internationalized domain names aren't supported.
 */
export function recordInternationalizedDomainNameError(
	domainName: string,
	flow: 'connect' | 'transfer'
): void {
	recordTracksEvent( 'calypso_domain_idn_not_supported_error', {
		domain_name: domainName,
		flow,
	} );
}
