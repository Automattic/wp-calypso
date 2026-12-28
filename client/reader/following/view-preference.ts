import { recordTracksEvent } from '@automattic/calypso-analytics';
import { isEnabled } from '@automattic/calypso-config';
import { useDispatch, useSelector } from 'calypso/state';
import { savePreference } from 'calypso/state/preferences/actions';
import { getPreference } from 'calypso/state/preferences/selectors';

export const READER_FOLLOWING_VIEW_PREFERENCE = 'reader_following_view';
export type ReaderFollowingView = 'recent' | 'stream';
export const DEFAULT_VIEW: ReaderFollowingView = 'stream';

export const useFollowingView = () => {
	const dispatch = useDispatch();
	const savedView: ReaderFollowingView = useSelector(
		( state ) => getPreference( state, READER_FOLLOWING_VIEW_PREFERENCE ) ?? DEFAULT_VIEW
	);
	// Without the toggle, anyone who saved the split view would have no way out of it.
	const currentView = isEnabled( 'reader/views' ) ? DEFAULT_VIEW : savedView;

	const setView = ( view: ReaderFollowingView ) => {
		dispatch( savePreference( READER_FOLLOWING_VIEW_PREFERENCE, view ) );
		recordTracksEvent( 'calypso_reader_following_view_toggle', {
			view: view,
		} );
	};

	return { currentView, setView };
};

// Separate from the preference above, which production still uses for the old views.
export const READER_VIEW_PREFERENCE = 'reader_view';
export type ReaderView = 'compact' | 'summary' | 'full-post';

export const useReaderView = () => {
	const dispatch = useDispatch();
	const savedView = useSelector( ( state ) => getPreference( state, READER_VIEW_PREFERENCE ) );
	const view: ReaderView =
		isEnabled( 'reader/views' ) && ( savedView === 'compact' || savedView === 'full-post' )
			? savedView
			: 'summary';

	const setView = ( newView: ReaderView ) => {
		dispatch( savePreference( READER_VIEW_PREFERENCE, newView ) );
	};

	return { view, setView };
};
