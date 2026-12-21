import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { domainNameServersRoute } from '../../../../app-dotcom/routes/domains/domain/name-servers/route';
import { Notice } from '../../../../components/notice';
import RouterLink from '../../../../components/router-link';
import type { Domain } from '@automattic/api-core';

interface DnsSecNameserversNoticeProps {
	domainName: string;
	domain: Domain;
}

/**
 * Explains that DNSSEC isn't managed automatically while the domain uses
 * external name servers, and points to the custom DNSKEY form.
 *
 * Returns `null` when DNSSEC is unsupported, already enabled, or the domain
 * already uses WordPress.com name servers.
 */
export const DnsSecNameserversNotice = ( { domainName, domain }: DnsSecNameserversNoticeProps ) => {
	if ( ! domain.is_dnssec_supported || domain.has_wpcom_nameservers || domain.is_dnssec_enabled ) {
		return null;
	}

	return (
		<Notice variant="info" title={ __( 'Your domain is using external name servers' ) }>
			{ createInterpolateElement(
				__(
					'We can only manage DNSSEC automatically when your domain is using WordPress.com name servers. Add the DNSKEY record from your DNS provider in the DNSSEC section below, or <updateNameServersLink>update your name servers</updateNameServersLink>.'
				),
				{
					updateNameServersLink: (
						<RouterLink to={ domainNameServersRoute.fullPath } params={ { domainName } } />
					),
				}
			) }
		</Notice>
	);
};
