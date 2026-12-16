import type { SupportedLayouts, View } from '@wordpress/dataviews';

export const DEFAULT_PER_PAGE = 25;

export const DEFAULT_LAYOUTS: SupportedLayouts = {
	table: {
		showMedia: false,
		titleField: 'name',
	},
};

// No default sort: the list preserves the order the endpoints return it in —
// active members from /users (agency owner first) followed by /user-invites.
export const DEFAULT_VIEW: View = {
	type: 'table',
	page: 1,
	perPage: DEFAULT_PER_PAGE,
	titleField: 'name',
	fields: [ 'role', 'status', 'added' ],
	filters: [],
};

// Wide enough for the longest status badge, translations included, on one line.
const STATUS_COLUMN_MIN_WIDTH = 140;

// Applied on top of the saved view, which replaces the default view rather than merging with it.
export function withTeamColumnStyles( view: View ): View {
	if ( view.type !== 'table' ) {
		return view;
	}
	return {
		...view,
		layout: {
			...view.layout,
			styles: {
				...view.layout?.styles,
				status: { ...view.layout?.styles?.status, minWidth: STATUS_COLUMN_MIN_WIDTH },
			},
		},
	};
}
