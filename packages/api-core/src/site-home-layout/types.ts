/**
 * The cards My Home's layout puts in front of the reader, built server-side.
 * Only the parts the Dashboard reads are typed.
 */
export interface HomeLayout {
	/** The view the cards come from, e.g. `VIEW_REACTIVATE_EXPIRED_PLAN`. */
	view_name?: string;
	/** Card ids, most prominent first. */
	primary?: string[];
}

export interface HomeLayoutSkipParams {
	/** Skips a whole view by dismissing its primary card, and answers with the next view. */
	view?: string;
	/** Dismisses one card of a view with several. */
	card?: string;
	/** When the skipped card may come back; without it the skip is permanent. */
	reminder?: '1d' | '1w';
}
