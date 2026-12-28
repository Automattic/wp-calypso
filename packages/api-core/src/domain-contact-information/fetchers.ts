import { wpcom } from '../wpcom-fetcher';
import type { RawCachedDomainContactDetails } from '../domain-whois/types';

export async function fetchDomainContactInformation(): Promise< RawCachedDomainContactDetails > {
	return await wpcom.req.get( '/me/domain-contact-information' );
}
