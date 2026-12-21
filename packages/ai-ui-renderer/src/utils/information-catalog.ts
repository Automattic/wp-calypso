import type { InteractiveUiCatalogDocument } from './definitions';

export const INFORMATION_CATALOG_ID = 'urn:automattic:ai-ui-renderer:information:v1';

export const INFORMATION_CATALOG_DOCUMENT: InteractiveUiCatalogDocument = {
	catalogId: INFORMATION_CATALOG_ID,
	instructions:
		'Show TaskProgress only while a task is running or after it finishes. Omit value when progress cannot be measured; use 100 only when the task is complete.',
	components: {
		KeyValueList: {
			type: 'object',
			description: 'A compact list of labeled values with muted labels.',
			properties: {
				items: {
					type: 'array',
					minItems: 1,
					items: {
						type: 'object',
						properties: { label: { type: 'string' }, value: { type: 'string' } },
						required: [ 'label', 'value' ],
					},
				},
				weight: { type: 'number' },
			},
			required: [ 'items' ],
		},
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
