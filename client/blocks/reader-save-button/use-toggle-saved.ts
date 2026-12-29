import { useTranslate } from 'i18n-calypso';
import { useIsPostSaved, useSavePost } from 'calypso/reader/data/saved-posts';
import { recordAction, recordGaEvent, recordTrackForPost } from 'calypso/reader/stats';
import { useDispatch } from 'calypso/state';
import { errorNotice } from 'calypso/state/notices/actions';
import type { Post } from 'calypso/reader/data/post';
import type { TrackPostData } from 'calypso/state/reader/analytics/types';
import type { TranslateResult } from 'i18n-calypso';

// wpcom surfaces the WP REST error code on `.code` (proxy) or `.error` (xhr).
function getErrorCode( error: unknown ) {
	const { code, error: legacyCode } = ( error ?? {} ) as { code?: unknown; error?: unknown };
	return typeof code === 'string' ? code : legacyCode;
}

/**
 * Whether the post is saved, and a function to save or unsave it. Use it in a component that stays
 * mounted after the click, such as a menu's parent and not its item, or a failure won't be reported.
 */
export function useToggleSaved( post: Post | null | undefined, options?: { enabled?: boolean } ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const saved = useIsPostSaved( post, options );
	const { savePost, unsavePost, isPending } = useSavePost();
	// Until the saved keys load, a click can't tell a save from an unsave.
	const isDisabled = isPending || saved === undefined;
	const showError = ( message: TranslateResult ) =>
		dispatch( errorNotice( message, { duration: 5000 } ) );

	const toggle = () => {
		if ( ! post || isDisabled ) {
			return;
		}

		if ( saved ) {
			unsavePost( post, {
				onError: () =>
					showError(
						translate(
							'Sorry, there was a problem removing that post from Saved. Please try again.'
						)
					),
			} );
			recordAction( 'unsaved_post' );
			recordGaEvent( 'Clicked Unsave Post' );
			recordTrackForPost( 'calypso_reader_article_unsaved', post as unknown as TrackPostData );
		} else {
			savePost( post, {
				onError: ( error ) =>
					showError(
						getErrorCode( error ) === 'saved_limit_reached'
							? translate( 'You’ve saved as many posts as you can. Remove some to save more.' )
							: translate( 'Sorry, there was a problem saving that post. Please try again.' )
					),
			} );
			recordAction( 'saved_post' );
			recordGaEvent( 'Clicked Save Post' );
			recordTrackForPost( 'calypso_reader_article_saved', post as unknown as TrackPostData );
		}
	};

	return { saved, isDisabled, toggle };
}
