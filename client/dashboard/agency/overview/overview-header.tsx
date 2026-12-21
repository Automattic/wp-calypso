import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { PageHeader } from '../../components/page-header';
import { Text } from '../../components/text';
import { formatDate } from '../../utils/datetime';

interface AgencyOverviewHeaderInfoProps {
	url?: string;
	/** Injected by the host app; the dashboard's locale hook is not available in a8c-for-agencies. */
	locale: string;
	createdAt?: string;
}

/**
 * The logo once it has loaded, and only if it is big enough to be a real logo: a site without
 * an icon gets a small generic globe back, which is left out, as the signup form does.
 */
function useLoadedLogo( url?: string ) {
	const [ loaded, setLoaded ] = useState< string >();
	useEffect( () => {
		if ( ! url ) {
			return;
		}
		let isCurrent = true;
		const image = new Image();
		image.onload = () => {
			if ( isCurrent && image.naturalWidth >= 48 ) {
				setLoaded( url );
			}
		};
		image.src = url;
		return () => {
			isCurrent = false;
		};
	}, [ url ] );
	return url && loaded === url ? url : undefined;
}

// Shared between the dashboard PageHeader and the a8c-for-agencies LayoutHeader.
export function AgencyOverviewHeaderInfo( {
	url,
	createdAt,
	locale,
}: AgencyOverviewHeaderInfoProps ) {
	const parsedDate = createdAt ? new Date( createdAt ) : undefined;
	const joinedDate = parsedDate && ! isNaN( parsedDate.getTime() ) ? parsedDate : undefined;

	return (
		<Text variant="muted" size={ 13 } lineHeight="20px">
			{ url && (
				<Link openInNewTab href={ url }>
					{ url.replace( /^https?:\/\//, '' ) }
				</Link>
			) }
			{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
			{ url && joinedDate && <span>{ ' · ' }</span> }
			{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
			{ joinedDate && (
				<span>
					{ sprintf(
						/* translators: %s is the date the agency joined the program. */
						__( 'Joined %s' ),
						formatDate( joinedDate, locale )
					) }
				</span>
			) }
		</Text>
	);
}

export default function AgencyOverviewHeader( {
	name,
	url,
	createdAt,
	locale,
	actions,
	logoUrl,
}: AgencyOverviewHeaderInfoProps & {
	name?: string;
	actions?: React.ReactNode;
	/** The agency's logo, beside its name. */
	logoUrl?: string;
} ) {
	const logo = useLoadedLogo( logoUrl );
	return (
		<PageHeader
			// The logo stands beside the name and the link line together.
			decoration={
				logo ? <img className="a4a-overview-header__logo" src={ logo } alt="" /> : undefined
			}
			title={
				name && <span className="a4a-overview-header__name">{ decodeEntities( name ) }</span>
			}
			actions={ actions }
			description={
				<AgencyOverviewHeaderInfo url={ url } createdAt={ createdAt } locale={ locale } />
			}
		/>
	);
}
