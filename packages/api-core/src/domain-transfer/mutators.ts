import { __, sprintf } from '@wordpress/i18n';
import { wpcom } from '../wpcom-fetcher';
import type { IpsTag } from './types';

export type DomainTransferRequest = {
	email: string;
	requested_at: string;
};

export async function updateDomainLock( domain: string, enabled: boolean ): Promise< void > {
	return wpcom.req.post( {
		path: `/domains/${ encodeURIComponent( domain ) }/transfer`,
		body: {
			domainStatus: JSON.stringify( {
				command: enabled ? 'lock' : 'unlock',
			} ),
		},
	} );
}

export async function requestTransferCode( domain: string ): Promise< void > {
	return wpcom.req.post( {
		path: `/domains/${ encodeURIComponent( domain ) }/transfer`,
		body: {
			domainStatus: JSON.stringify( {
				command: 'only-send-code',
			} ),
		},
	} );
}

export async function saveIpsTag( domain: string, ipsTag: string ): Promise< void > {
	return wpcom.req.post( {
		path: `/domains/${ encodeURIComponent( domain ) }/transfer`,
		body: {
			domainStatus: JSON.stringify( {
				command: 'set-ips-tag',
				payload: { ips_tag: ipsTag },
			} ),
		},
	} );
}

export async function fetchIpsTagList(): Promise< IpsTag[] > {
	const errorMessage = sprintf(
		/* translators: %(list)s is the name of the list being fetched. */
		__( 'Failed to fetch %(list)s list. Please refresh the page and try again.' ),
		{ list: 'IPS tag' }
	);
	try {
		const response = await fetch( 'https://widgets.wp.com/domains/ips-tag-list.min.json' );
		if ( ! response.ok ) {
			throw new Error( errorMessage );
		}
		return await response.json();
	} catch ( error ) {
		throw new Error( errorMessage, { cause: error } );
	}
}

export async function fetchDomainTransferRequest(
	domain: string,
	siteId: number
): Promise< DomainTransferRequest | null > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/domains/${ encodeURIComponent( domain ) }/transfer-to-any-user`,
	} );
}

export async function updateDomainTransferRequest(
	domain: string,
	siteId: number,
	email: string
): Promise< void > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/domains/${ encodeURIComponent( domain ) }/transfer-to-any-user`,
		body: { email },
	} );
}

export async function deleteDomainTransferRequest(
	domain: string,
	siteId: number
): Promise< void > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/domains/${ encodeURIComponent( domain ) }/transfer-to-any-user/delete`,
	} );
}

export async function domainTransferToUser(
	domain: string,
	siteId: number,
	userId: string
): Promise< void > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/domains/${ encodeURIComponent( domain ) }/transfer-to-user/${ userId }`,
	} );
}

export async function transferDomainToSite(
	domain: string,
	siteId: number,
	targetSiteId: number
): Promise< void > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/domains/${ encodeURIComponent( domain ) }/transfer-to-site/${ targetSiteId }`,
	} );
}

export async function startDomainInboundTransfer(
	siteId: number,
	domain: string,
	authCode: string
): Promise< void > {
	if ( ! domain || ! siteId ) {
		throw new Error( 'Missing siteId or domain' );
	}

	return wpcom.req.get(
		{
			path: `/domains/${ encodeURIComponent( domain ) }/inbound-transfer-start/${ siteId }`,
		},
		{
			auth_code: authCode,
		}
	);
}
