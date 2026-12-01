import AsyncLoad from 'calypso/components/async-load';
import { isRecommendedBlogsLocale } from 'calypso/reader/onboarding-rsm/recommended-blogs/locale';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';

// The section carries every researched list, so it loads only for readers who
// can see it, rather than with this chunk on every Search visit.
const loadRecommendations = () =>
	import(
		/* webpackChunkName: "async-load-calypso-reader-search-recommended-blogs" */ './followed-interest-recommendations'
	);

export function SearchRecommendedBlogs() {
	const isLoggedIn = useSelector( isUserLoggedIn );
	if ( ! isLoggedIn || ! isRecommendedBlogsLocale() ) {
		return null;
	}
	return (
		<AsyncLoad require={ loadRecommendations } placeholder={ null } loadFailureFallback={ null } />
	);
}
