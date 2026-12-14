import { DomainSubtype, Domain } from '@automattic/api-core';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { domainNameServersRoute } from '../../../../app-dotcom/routes/domains/domain/name-servers/route';
import { siteDomainsRoute } from '../../../../app-dotcom/routes/sites/site/domains/route';
import InlineSupportLink from '../../../../components/inline-support-link';
import { Notice } from '../../../../components/notice';
import RouterLink from '../../../../components/router-link';

interface DomainForwardingNoticeProps {
	domainName: string;
	domainData: Domain;
}

export const DomainForwardingNotice = ( {
	domainName,
	domainData,
}: DomainForwardingNoticeProps ) => {
	const hasEnTranslation = useHasEnTranslation();

	if ( ! domainData?.has_wpcom_nameservers ) {
		if ( domainData.subtype.id === DomainSubtype.DOMAIN_CONNECTION ) {
			return (
				<Notice variant="warning" title={ __( 'Your domain is using external name servers' ) }>
					{ createInterpolateElement(
						__(
							'This means that the Domain Forwarding records you’re editing won’t be in effect until you switch to use WordPress.com name servers. <learnMoreLink />'
						),
						{
							learnMoreLink: <InlineSupportLink supportContext="map-domain-update-name-servers" />,
						}
					) }
				</Notice>
			);
		}
		return (
			<Notice variant="warning" title={ __( 'Your domain is using external name servers' ) }>
				{ createInterpolateElement(
					__(
						'This means that the Domain Forwarding records you’re editing won’t be in effect until you switch to use WordPress.com name servers. <link>You can update your name servers here</link>'
					),
					{
						link: <RouterLink to={ domainNameServersRoute.fullPath } params={ { domainName } } />,
					}
				) }
			</Notice>
		);
	} else if ( domainData?.primary_domain && ! domainData?.is_domain_only_site ) {
		return (
			<Notice variant="info">
				{ hasEnTranslation(
					'<domainName/> is your site’s main address, so only a subdomain can be forwarded. <link>Set a new primary site address</link> to forward the whole name.'
				)
					? createInterpolateElement(
							__(
								'<domainName/> is your site’s main address, so only a subdomain can be forwarded. <link>Set a new primary site address</link> to forward the whole name.'
							),
							{
								domainName: <>{ domainName }</>,
								link: (
									<RouterLink
										to={ siteDomainsRoute.fullPath }
										params={ { siteSlug: domainData?.site_slug } }
									/>
								),
							}
						)
					: createInterpolateElement(
							__(
								'This domain is your site’s main address. You can forward subdomains or <link>set a new primary site address</link> to forward the root domain.'
							),
							{
								link: (
									<RouterLink
										to={ siteDomainsRoute.fullPath }
										params={ { siteSlug: domainData?.site_slug } }
									/>
								),
							}
						) }
			</Notice>
		);
	}

	return null;
};
