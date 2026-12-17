import useSiteDomainsWithAssembler from 'calypso/lib/domains/use-site-domains-with-assembler';
import { hasTitanMailWithUs } from 'calypso/lib/titan';
import { useSelector } from 'calypso/state';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import type { ResponseDomain } from 'calypso/lib/domains/types';

export default function useFirstTitanDomainForCurrentSite(): ResponseDomain | undefined {
	const siteId = useSelector( getSelectedSiteId );
	const siteDomains = useSiteDomainsWithAssembler( siteId ?? undefined );
	return siteDomains.find( hasTitanMailWithUs );
}
