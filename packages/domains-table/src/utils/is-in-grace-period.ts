import { subDays } from 'date-fns';
import { ResponseDomain } from './types';

export function isDomainInGracePeriod( domain: Pick< ResponseDomain, 'expiry' > ) {
	return !! domain.expiry && subDays( new Date(), 18 ) <= new Date( domain.expiry );
}
