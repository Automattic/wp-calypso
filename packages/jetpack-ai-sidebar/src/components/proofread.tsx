/**
 * Proofread - renderer for the Proofreader (spelling & grammar) flow.
 *
 * Shares the flat item-list behaviour with Generate Feedback (FeedbackList),
 * and adds an "Accept all" action plus a saved-version note in the summary.
 */

/**
 * External dependencies
 */
import { __ } from '@wordpress/i18n';
/**
 * Internal dependencies
 */
import { useIsEditingPage } from '../utils/review-post-context';
import FeedbackList, {
	type EditorPostId,
	type FeedbackListItem,
	type FeedbackListSection,
} from './feedback-list';
import type { OnResponseAction } from '../utils/response-action';

export interface ProofreadProps {
	summary: string;
	items?: FeedbackListItem[];
	sections?: FeedbackListSection[];
	postId?: EditorPostId;
	isMessageStale?: boolean;
	toolCallId?: string;
	onResponseAction?: OnResponseAction;
}

/** Configures the shared feedback list for proofreader results. */
export default function Proofread( {
	summary,
	items,
	sections,
	postId,
	isMessageStale,
	toolCallId,
	onResponseAction,
}: ProofreadProps ) {
	const isPage = useIsEditingPage();

	return (
		<FeedbackList
			componentType="proofread"
			summary={ summary }
			items={ items }
			sections={ sections }
			postId={ postId }
			isMessageStale={ isMessageStale }
			toolCallId={ toolCallId }
			onResponseAction={ onResponseAction }
			sectionFallbackTitle={ __( 'Suggested edits', __i18n_text_domain__ ) }
			staleWarning={
				isPage
					? __(
							'Review context changed. Run the spelling and grammar check again for this page.',
							__i18n_text_domain__
						)
					: __(
							'Review context changed. Run the spelling and grammar check again for this post.',
							__i18n_text_domain__
						)
			}
			failureMessage={ __(
				'Could not apply this fix. Check the text and try again.',
				__i18n_text_domain__
			) }
			summaryNotes={ [
				{
					text: __( 'Spelling and grammar check complete.', __i18n_text_domain__ ),
					modifier: 'completed-note',
				},
				{
					text: __( 'Reviews your last saved version.', __i18n_text_domain__ ),
					modifier: 'saved-note',
				},
			] }
			enableBulkApply
		/>
	);
}
