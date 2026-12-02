import type { InteractiveUiCatalogDocument } from './definitions';

export const STATUS_CATALOG_ID = 'urn:automattic:ai-ui-renderer:status:v1';

export const STATUS_CATALOG_DOCUMENT: InteractiveUiCatalogDocument = {
	catalogId: STATUS_CATALOG_ID,
	instructions:
		'Show TaskProgress only while a task is running or after it finishes. Omit value when progress cannot be measured; use 100 only when the task is complete.',
	components: {
		TaskProgress: {
			type: 'object',
			description: 'An accessible task progress bar using WordPress UI.',
			properties: {
				label: { type: 'string', minLength: 1 },
				value: { type: 'number', minimum: 0, maximum: 100 },
				weight: { type: 'number' },
			},
			required: [ 'label' ],
		},
	},
};
