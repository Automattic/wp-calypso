import { DomainAvailabilityStatus, type DomainAvailability } from '@automattic/api-core';
import { createElement, createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { getAvailabilityNotice } from '../../helpers/get-availability-notice';
import { isConnectedDomainMoveToNewSite } from '../../helpers/is-connected-domain-move-to-new-site';
import { isConnectedToOtherAccount } from '../../helpers/is-connected-to-other-account';
import { DEFAULT_CONTEXT_VALUE } from '../../page/context';
import type { NamePulseResultsLayout } from './get-results-layout';
import type { DomainSearchContextType } from '../../page/types';
import type { ReactNode } from 'react';

/** What the classic notices read from the page: links back into the flow, and whether it offers moves. */
export type NamePulseNoticePage = Pick<
	DomainSearchContextType,
	'events' | 'currentSiteUrl' | 'currentSiteId' | 'config'
>;

export interface NamePulseNotice {
	status: 'warning' | 'neutral' | 'error';
	message: ReactNode;
	/** Set when the domain is registered elsewhere and could be brought over. */
	transferDomain?: string;
	/** Set when the domain is connected by another account, so the user can skip it in skippable flows. */
	skip?: { domainName: string; availabilityStatus: DomainAvailabilityStatus };
	/** Set when the user already owns the domain and the page says where to manage it. */
	manageDomainUrl?: string;
	/** Set when the domain is connected to another of the user's sites and can move to the new one. */
	move?: DomainAvailability & { other_site_domain: string };
	/** Only the notices about how the query was read. */
	dismissible?: true;
}

const REGISTERED_ELSEWHERE = [
	DomainAvailabilityStatus.TRANSFERRABLE,
	DomainAvailabilityStatus.TRANSFERRABLE_PREMIUM,
	DomainAvailabilityStatus.MAPPABLE,
];

const OWNED_BY_USER = [
	DomainAvailabilityStatus.REGISTERED_SAME_SITE,
	DomainAvailabilityStatus.REGISTERED_OTHER_SITE_SAME_USER,
];

// `registered_domain` means registered *with* WordPress.com, not elsewhere.
// MAPPED_SAME_SITE_REGISTRABLE is left out: it is still registrable here.
const CONNECTED_TO_WPCOM = [
	DomainAvailabilityStatus.REGISTERED,
	DomainAvailabilityStatus.MAPPED,
	DomainAvailabilityStatus.MAPPED_SAME_SITE_TRANSFERRABLE,
	DomainAvailabilityStatus.MAPPED_SAME_SITE_NOT_TRANSFERRABLE,
	DomainAvailabilityStatus.MAPPED_OTHER_SITE_SAME_USER,
	DomainAvailabilityStatus.MAPPED_OTHER_SITE_SAME_USER_REGISTRABLE,
];

// Statuses Name Pulse explains with the classic page's notice, word for word.
const CLASSIC_NOTICE = [
	DomainAvailabilityStatus.IN_REDEMPTION,
	DomainAvailabilityStatus.TRANSFER_PENDING,
	DomainAvailabilityStatus.TRANSFER_PENDING_SAME_USER,
	DomainAvailabilityStatus.MAINTENANCE,
	DomainAvailabilityStatus.PURCHASES_DISABLED,
	DomainAvailabilityStatus.AVAILABLE_RESERVED,
	DomainAvailabilityStatus.INVALID,
	DomainAvailabilityStatus.INVALID_LENGTH,
	DomainAvailabilityStatus.NOT_REGISTRABLE,
	DomainAvailabilityStatus.RECENTLY_EXPIRED,
	DomainAvailabilityStatus.CONFLICTING_CNAME_EXISTS,
	DomainAvailabilityStatus.DOMAIN_SUGGESTIONS_THROTTLED,
	DomainAvailabilityStatus.DOMAIN_AVAILABILITY_THROTTLED,
];

const UNSUPPORTED_ENDING = [
	DomainAvailabilityStatus.INVALID_TLD,
	DomainAvailabilityStatus.TLD_NOT_SUPPORTED,
	DomainAvailabilityStatus.TLD_NOT_SUPPORTED_AND_DOMAIN_NOT_AVAILABLE,
	DomainAvailabilityStatus.TLD_NOT_SUPPORTED_TEMPORARILY,
];

function fromAvailability(
	verdict: DomainAvailability,
	page: NamePulseNoticePage
): NamePulseNotice | null {
	if ( REGISTERED_ELSEWHERE.includes( verdict.status ) ) {
		return {
			status: 'neutral',
			message: createInterpolateElement( __( '<domain /> is already registered.' ), {
				domain: createElement( 'strong', null, verdict.domain_name ),
			} ),
			transferDomain: verdict.domain_name,
		};
	}

	if ( OWNED_BY_USER.includes( verdict.status ) ) {
		const { getDomainManagementUrl } = page.config;

		return {
			status: 'neutral',
			message: __( 'You already own this domain.' ),
			...( getDomainManagementUrl && {
				manageDomainUrl: getDomainManagementUrl( verdict.domain_name ),
			} ),
		};
	}

	if (
		isConnectedDomainMoveToNewSite(
			verdict,
			page.config.includeOwnedDomainInSuggestions,
			!! page.currentSiteUrl || !! page.currentSiteId
		)
	) {
		return {
			status: 'neutral',
			message: __( 'This domain is already connected to a WordPress.com site.' ),
			move: verdict,
		};
	}

	if ( CONNECTED_TO_WPCOM.includes( verdict.status ) ) {
		return {
			status: 'error',
			message: __( 'This domain is already connected to a WordPress.com site.' ),
			...( isConnectedToOtherAccount( verdict ) && {
				skip: { domainName: verdict.domain_name, availabilityStatus: verdict.status },
			} ),
		};
	}

	if ( verdict.status === DomainAvailabilityStatus.PENDING_DELETE_NOT_TRANSFERRABLE ) {
		return {
			status: 'error',
			message: __(
				'This domain is being deleted by its registry. It can be registered again once the registry releases it.'
			),
		};
	}

	if ( verdict.status === DomainAvailabilityStatus.RESTRICTED ) {
		return {
			status: 'error',
			message: __( 'This is a free WordPress.com subdomain. You can’t map it to another site.' ),
		};
	}

	if (
		verdict.status === DomainAvailabilityStatus.AVAILABLE_PREMIUM &&
		! verdict.is_supported_premium_domain
	) {
		return {
			status: 'error',
			message: createInterpolateElement(
				sprintf(
					/* translators: %(domain)s is the domain name */
					__(
						"Sorry, <strong>%(domain)s</strong> is a premium domain. We don't support purchasing this premium domain on WordPress.com."
					),
					{ domain: verdict.domain_name }
				),
				{ strong: createElement( 'strong' ) }
			),
		};
	}

	if ( CLASSIC_NOTICE.includes( verdict.status ) ) {
		const classic = getAvailabilityNotice(
			verdict.domain_name,
			verdict,
			page.events,
			page.currentSiteUrl
		);

		return (
			classic && {
				status: classic.severity === 'info' ? 'neutral' : 'error',
				message: classic.message,
			}
		);
	}

	if ( UNSUPPORTED_ENDING.includes( verdict.status ) ) {
		return {
			status: 'error',
			message: sprintf(
				// translators: %(tld)s is a domain ending, such as "com".
				__( '.%(tld)s domains are not available for registration on WordPress.com.' ),
				{ tld: verdict.tld }
			),
		};
	}

	return null;
}

function fromQueryShape( layout: NamePulseResultsLayout ): NamePulseNotice | null {
	if ( layout.mode === 'empty' ) {
		return null;
	}

	if ( layout.unknownEnding ) {
		return {
			status: 'warning',
			dismissible: true,
			message: __(
				'We don’t recognize that ending. Try .com or .blog, or enter just the name and we’ll suggest the rest.'
			),
		};
	}

	if ( layout.subdomain && layout.fqdn ) {
		return {
			status: 'warning',
			dismissible: true,
			message: sprintf(
				// translators: %(domain)s is the domain searched instead, without the subdomain.
				__(
					'Domains are registered without a subdomain. Showing results for “%(domain)s” instead.'
				),
				{ domain: layout.fqdn.fullDomain }
			),
		};
	}

	if ( layout.isFreeSubdomain ) {
		return {
			status: 'warning',
			dismissible: true,
			message: sprintf(
				// translators: %(name)s is the name searched instead of the free subdomain.
				__(
					'That’s a free WordPress.com subdomain, not a domain you can register. Showing results for “%(name)s” instead.'
				),
				{ name: layout.baseName }
			),
		};
	}

	return null;
}

/**
 * A verdict on the domain being shown outranks an explanation of how the query
 * was read, so a registered root domain wins over "we dropped the subdomain".
 */
export function getNamePulseNotice(
	layout: NamePulseResultsLayout,
	availability?: DomainAvailability,
	page: NamePulseNoticePage = DEFAULT_CONTEXT_VALUE
): NamePulseNotice | null {
	const verdictNotice = availability ? fromAvailability( availability, page ) : null;

	return verdictNotice ?? fromQueryShape( layout );
}
