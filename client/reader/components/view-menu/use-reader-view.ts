import { isEnabled } from '@automattic/calypso-config';
import { useDispatch, useSelector } from 'calypso/state';
import { savePreference } from 'calypso/state/preferences/actions';
import { getPreference } from 'calypso/state/preferences/selectors';

// Separate from `reader_following_view`, which production still uses for the old views.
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
