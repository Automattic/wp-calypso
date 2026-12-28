import { isEnabled } from '@automattic/calypso-config';
import clsx from 'clsx';
import { fixMe, translate } from 'i18n-calypso';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncLoad from 'calypso/components/async-load';
import BloganuaryHeader from 'calypso/components/bloganuary-header';
import NavigationHeader from 'calypso/components/navigation-header';
import ResurrectedWelcomeModalGate from 'calypso/components/resurrected-welcome-modal';
import DiscoverNewBlogs from 'calypso/reader/new-blogs';
import { useNewBlogs } from 'calypso/reader/new-blogs/use-new-blogs';
import ReaderOnboardingGate from 'calypso/reader/onboarding-rsm/gate';
import SuggestionProvider from 'calypso/reader/search-stream/suggestion-provider';
import { ShelvesRetiredModal } from 'calypso/reader/shelves-retired';
import ReaderStream from 'calypso/reader/stream';
import { useDispatch } from 'calypso/state';
import { selectSidebarRecentSite } from 'calypso/state/reader-ui/sidebar/actions';
import Recent from '../recent';
import { useFollowingView, useReaderView } from './view-preference';
import ViewToggle from './view-toggle';
import { WriteButton } from './write-button';
import './style.scss';

const loadTrackResurrections = () =>
	import(
		/* webpackChunkName: "async-load-calypso-lib-analytics-track-resurrections" */ 'calypso/lib/analytics/track-resurrections'
	);

function FollowingStream( {
	suppressReaderOnboarding: forceSuppressReaderOnboarding = false,
	...props
} ) {
	const { currentView } = useFollowingView();
	const { view } = useReaderView();
	const dispatch = useDispatch();
	const [ isResurrectedModalVisible, setIsResurrectedModalVisible ] = useState( false );
	const [ shouldDelayReaderOnboarding, setShouldDelayReaderOnboarding ] = useState( false );
	const [ readerOnboardingShouldShow, setReaderOnboardingShouldShow ] = useState( false );

	const handleReaderOnboardingRender = useCallback(
		( willRender: boolean ) => {
			setReaderOnboardingShouldShow( willRender );
			if ( willRender && isResurrectedModalVisible ) {
				setShouldDelayReaderOnboarding( true );
			}
			if ( ! willRender ) {
				setShouldDelayReaderOnboarding( false );
			}
		},
		[ isResurrectedModalVisible ]
	);

	useEffect( () => {
		if ( shouldDelayReaderOnboarding && ! isResurrectedModalVisible ) {
			setShouldDelayReaderOnboarding( false );
		}
	}, [ shouldDelayReaderOnboarding, isResurrectedModalVisible ] );

	const suppressReaderOnboarding =
		forceSuppressReaderOnboarding ||
		( readerOnboardingShouldShow && ( isResurrectedModalVisible || shouldDelayReaderOnboarding ) );

	// "Discover new blogs" (READ-542): one bounded block in the Recent feed,
	// in the third spot (after two recent posts), per the READ-542 thread. Only
	// on the "all subscriptions" feed, never on a single site's feed, and not
	// mounted at all while loading, for cold-start users, or once hidden —
	// all of which leave `recs` empty.
	const isNewBlogsView = currentView !== 'recent' && ! props.feedId;
	const { recs, isHidden, dismissBlog, hide, markSeen, markOpened, markFollowToggled } =
		useNewBlogs( { isActive: isNewBlogsView } );
	const showNewBlogs =
		isEnabled( 'reader/discover-new-blogs' ) && isNewBlogsView && ! isHidden && recs.length > 0;
	// Memoised so the stream only rebuilds its item list when the recs change.
	const newBlogsBlock = useMemo(
		() =>
			showNewBlogs ? (
				<DiscoverNewBlogs
					recs={ recs }
					dismissBlog={ dismissBlog }
					hide={ hide }
					markSeen={ markSeen }
					markOpened={ markOpened }
					markFollowToggled={ markFollowToggled }
				/>
			) : null,
		[ showNewBlogs, recs, dismissBlog, hide, markSeen, markOpened, markFollowToggled ]
	);

	// Set the selected feed based on route param.
	useEffect( () => {
		// Note that 'null' specifically sets the all view.
		dispatch( selectSidebarRecentSite( { feedId: Number( props.feedId ) || null } ) );
	}, [ props.feedId, dispatch ] );

	return (
		<>
			{ currentView === 'recent' ? (
				<Recent
					viewToggle={
						<>
							<ViewToggle />
							<WriteButton />
						</>
					}
				/>
			) : (
				<ReaderStream
					{ ...props }
					className="following-stream"
					view={ view }
					inStreamBlock={ newBlogsBlock }
					inStreamBlockPosition={ 2 }
				>
					<BloganuaryHeader />
					<NavigationHeader
						title={ translate( 'Recent' ) }
						subtitle={ fixMe( {
							text: 'Latest from your subscriptions.',
							newCopy: translate( 'Latest from your subscriptions.' ),
							oldCopy: translate( 'Fresh content from blogs you follow.' ),
						} ) }
						className={ clsx( 'following-stream-header' ) }
					>
						<ViewToggle />
						<WriteButton />
					</NavigationHeader>
					<ReaderOnboardingGate
						onRender={ handleReaderOnboardingRender }
						isSuppressed={ suppressReaderOnboarding }
					/>
				</ReaderStream>
			) }
			<ResurrectedWelcomeModalGate onVisibilityChange={ setIsResurrectedModalVisible } />
			<ShelvesRetiredModal />
			<AsyncLoad require={ loadTrackResurrections } placeholder={ null } />
		</>
	);
}

export default SuggestionProvider( FollowingStream );
