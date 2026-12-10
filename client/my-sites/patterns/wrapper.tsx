import { useLocale } from '@automattic/i18n-utils';
import Main from 'calypso/components/main';
import { GlobalFooter } from 'calypso/layout/global-footer';
import { Nav2026UniversalHeader } from 'calypso/layout/nav-2026-universal-header';
import { getOnboardingUrl } from 'calypso/my-sites/patterns/paths';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';

import './style.scss';

export const PatternsWrapper = ( { children }: React.PropsWithChildren ) => {
	const isLoggedIn = useSelector( isUserLoggedIn );
	const locale = useLocale();

	return (
		<>
			{ isLoggedIn && (
				<Nav2026UniversalHeader isLoggedIn startUrl={ getOnboardingUrl( locale, isLoggedIn ) } />
			) }

			<Main fullWidthLayout>{ children }</Main>

			{ isLoggedIn && <GlobalFooter isLoggedIn /> }
		</>
	);
};
