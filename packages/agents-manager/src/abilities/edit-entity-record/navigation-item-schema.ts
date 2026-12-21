// Shared with the WebMCP contract, which can't import the ability without its callback.
export const NAVIGATION_ITEM_SCHEMA = {
	type: 'object',
	properties: {
		clientId: { type: 'string' },
		label: { type: 'string' },
		url: { type: 'string' },
		id: { type: [ 'number', 'string' ] },
		kind: { type: 'string' },
		type: { type: 'string' },
		opensInNewTab: { type: 'boolean' },
		items: { type: 'array', items: { type: 'object' } },
	},
	additionalProperties: false,
};
