import { getTld } from '@automattic/domain-search';
import { __, sprintf } from '@wordpress/i18n';
import type { DomainLegalAgreement } from '@automattic/api-core';

// `legal_agreements` comes from the registrant WHOIS entry, the other two fields from the domain details.
export interface AgreementSource {
	domain: string;
	domain_registration_agreement_url?: string;
	legal_agreements?: DomainLegalAgreement[];
}

const FALLBACK_AGREEMENT_URL =
	'https://wordpress.com/automattic-domain-name-registration-agreement/';

// In a bulk edit, a domain with no agreement data must still get an agreement
// to consent to, even when the other selected domains have theirs.
function getStandardAgreementUrl( domain: AgreementSource ): string | undefined {
	if ( domain.domain_registration_agreement_url ) {
		return domain.domain_registration_agreement_url;
	}
	return domain.legal_agreements?.length ? undefined : FALLBACK_AGREEMENT_URL;
}

function getTlds( domainNames: string[] ): string[] {
	return Array.from( new Set( domainNames.map( ( domainName ) => `.${ getTld( domainName ) }` ) ) );
}

export function getContactFormAgreements( domains: AgreementSource[] ): DomainLegalAgreement[] {
	const legalAgreements = domains.flatMap( ( domain ) => domain.legal_agreements ?? [] );
	const legalAgreementUrls = new Set( legalAgreements.map( ( agreement ) => agreement.url ) );

	// A TLD-specific agreement can repeat the standard agreement URL (as for .de),
	// so the TLD-specific entry wins and keeps its place in the registry's order.
	const domainNamesByStandardUrl = new Map< string, string[] >();
	for ( const domain of domains ) {
		const url = getStandardAgreementUrl( domain );
		if ( ! url || legalAgreementUrls.has( url ) ) {
			continue;
		}
		const domainNames = domainNamesByStandardUrl.get( url ) ?? [];
		if ( ! domainNames.includes( domain.domain ) ) {
			domainNames.push( domain.domain );
		}
		domainNamesByStandardUrl.set( url, domainNames );
	}

	// Domains on different registrars can share a TLD. The TLD then does not tell
	// their agreements apart, so the titles name the domains.
	const tldsOfEachAgreement = Array.from( domainNamesByStandardUrl.values() ).flatMap( getTlds );
	const isTldShared = new Set( tldsOfEachAgreement ).size < tldsOfEachAgreement.length;

	const standardAgreements = Array.from( domainNamesByStandardUrl, ( [ url, domainNames ] ) => {
		if ( domainNamesByStandardUrl.size === 1 ) {
			return { url, title: __( 'Domain Registration Agreement' ) };
		}
		return {
			url,
			title: sprintf(
				/* translators: %s is a comma-separated list of TLDs or domain names, for example ".com, .blog" */
				__( 'Domain Registration Agreement (%s)' ),
				( isTldShared ? domainNames : getTlds( domainNames ) ).join( ', ' )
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
