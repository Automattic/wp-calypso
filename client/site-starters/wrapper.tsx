import { isEnabled } from '@automattic/calypso-config';
import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { getFooterColorway } from '@automattic/wpcom-template-parts';
import Main from 'calypso/components/main';
import { GlobalFooter } from 'calypso/layout/global-footer';
import { Nav2026UniversalHeader } from 'calypso/layout/nav-2026-universal-header';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';

import './style.scss';

export const SiteStartersWrapper = ( { children }: React.PropsWithChildren ) => {
	const isLoggedIn = useSelector( isUserLoggedIn );
	const locale = useLocale();
	const footerColorway = getFooterColorway(
		isEnabled( 'footer-redesign/2026' ),
		isEnabled( 'footer/dark' )
	);

	return (
		<>
			{ isLoggedIn && (
				<Nav2026UniversalHeader
					isLoggedIn
					startUrl={ localizeUrl( 'https://wordpress.com/start', locale, isLoggedIn ) }
				/>
			) }

			<Main fullWidthLayout>{ children }</Main>

			{ isLoggedIn && <GlobalFooter isLoggedIn colorway={ footerColorway } /> }
		</>
	);
};
