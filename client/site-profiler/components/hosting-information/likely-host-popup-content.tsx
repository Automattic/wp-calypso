import { translate } from 'i18n-calypso';
import type { HostingProvider } from 'calypso/data/site-profiler/types';

interface Props {
	hostingProvider?: HostingProvider;
}

function getSourceExplanation( source: HostingProvider[ 'source' ] ) {
	switch ( source ) {
		case 'nameserver':
			return translate(
				'We found this host from the site’s nameservers. They can belong to a different company than the one hosting the site.'
			);
		case 'dns_records':
			return translate(
				'We found this host from the site’s DNS records. They can belong to a different company than the one hosting the site.'
			);
		case 'ip_range':
		case 'asn':
			return translate(
				'We found this host from the site’s IP address. A CDN in front of a different host can use the same addresses.'
			);
		default:
			return translate( 'We couldn’t confirm this host.' );
	}
}

export default function LikelyHostPopupContent( { hostingProvider }: Props ) {
	const cdnName = hostingProvider?.cdn?.name;

	return (
		<>
			<p>{ getSourceExplanation( hostingProvider?.source ) }</p>
			{ cdnName && (
				<p>
					{ translate( 'The site is behind %(cdnName)s, a CDN that hides the real host.', {
						args: { cdnName },
					} ) }
				</p>
			) }
		</>
	);
}
