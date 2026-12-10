import { __, sprintf } from '@wordpress/i18n';
import { getTopLevelOfTld } from '../../utils/domain';
import type { Domain, DomainLegalAgreement } from '@automattic/api-core';

const FALLBACK_AGREEMENT_URL =
	'https://wordpress.com/automattic-domain-name-registration-agreement/';

export function getContactFormAgreements( domains: Domain[] ): DomainLegalAgreement[] {
	const legalAgreements = domains.flatMap( ( domain ) => domain.legal_agreements ?? [] );
	const legalAgreementUrls = new Set( legalAgreements.map( ( agreement ) => agreement.url ) );

	// A TLD-specific agreement can repeat the standard agreement URL (as for .de),
	// so the TLD-specific entry wins and keeps its place in the registry's order.
	const tldsByStandardUrl = new Map< string, string[] >();
	for ( const domain of domains ) {
		const url = domain.domain_registration_agreement_url;
		if ( ! url || legalAgreementUrls.has( url ) ) {
			continue;
		}
		const tld = `.${ getTopLevelOfTld( domain.domain ) }`;
		const tlds = tldsByStandardUrl.get( url ) ?? [];
		if ( ! tlds.includes( tld ) ) {
			tlds.push( tld );
		}
		tldsByStandardUrl.set( url, tlds );
	}

	const standardAgreements = Array.from( tldsByStandardUrl, ( [ url, tlds ] ) => {
		if ( tldsByStandardUrl.size === 1 ) {
			return { url, title: __( 'Domain Registration Agreement' ) };
		}
		return {
			url,
			title: sprintf(
				/* translators: %s is a comma-separated list of TLDs, for example ".com, .blog" */
				__( 'Domain Registration Agreement (%s)' ),
				tlds.join( ', ' )
			),
		};
	} );

	const seenLegalAgreementUrls = new Set< string >();
	const uniqueLegalAgreements = legalAgreements.filter( ( agreement ) => {
		if ( seenLegalAgreementUrls.has( agreement.url ) ) {
			return false;
		}
		seenLegalAgreementUrls.add( agreement.url );
		return true;
	} );

	const agreements = [ ...standardAgreements, ...uniqueLegalAgreements ];
	if ( agreements.length === 0 ) {
		return [ { url: FALLBACK_AGREEMENT_URL, title: __( 'Domain Registration Agreement' ) } ];
	}

	return agreements;
}
