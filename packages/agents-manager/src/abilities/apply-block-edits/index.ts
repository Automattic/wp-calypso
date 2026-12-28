import { __ } from '@wordpress/i18n';
import { BIG_SKY_ABILITY_CATEGORY } from '../constants';
import { applyBlockEditsCallback } from './callback';
import type { Ability } from '@wordpress/abilities';

/**
 * The chat agent never calls this directly: the backend's block-editing tools
 * delegate their edits to it. So only browser agents read the description, and
 * it may name their tools. The `big-sky/` name and category are the keys the
 * backend route allowlists match on — renaming either drops it everywhere.
 */
export const applyBlockEditsAbility: Ability = {
	name: 'big-sky/apply-block-edits',
	label: __( 'Apply Block Edits', __i18n_text_domain__ ),
	category: BIG_SKY_ABILITY_CATEGORY,
	description:
		'Applies deterministic edits to the current block-editor canvas. Call agents_manager__get_block_tree immediately before every edit and use the returned clientId values unchanged. To insert a section or several blocks at once, write serialized Gutenberg block markup and pass it as an insert blockMarkup value. For a ready-made section, get the markup of a pattern with the wpcom-patterns-get tool of the WordPress.com MCP. Call wpcom__get_block_schemas first to check block names and attributes. The change remains unsaved and reviewable in the editor.',
	input_schema: {
		type: 'object',
		properties: {
			updates: {
				type: 'array',
				description: 'Array of block updates to apply',
			},
			inserts: {
				type: 'array',
				description: 'Array of block insertions to apply',
			},
			deletes: {
				type: 'array',
				description: 'Array of block deletions (clientIds) to apply',
			},
			summary: {
				type: 'string',
				description: 'Summary message to show to the user',
			},
			followUpTasks: {
				type: 'boolean',
				description:
					'Deprecated. This tool always returns to the agent with a success or error message.',
			},
			visualCheckPending: {
				type: 'boolean',
				description:
					'Set by the server, never by the model: the acknowledgement for this call may be held back until the canvas capture attached to the result has been looked at. Forwarded to the client only when a capture was actually produced.',
			},
			visualCheckClientIds: {
				type: 'array',
				items: { type: 'string' },
				description:
					'ClientIds of the blocks this edit is being compared against, whenever the request is to make something look like something else on the page — in any property: "make this match the other section", "same color as the subscribe section background", "use the heading font from the hero", "make these buttons look like the ones above", "line these up", "same spacing as above". Name the blocks being matched TO, not the blocks being edited — and the block that carries what is being matched (for a section\'s background, the section\'s group). The result is checked against a capture that otherwise frames only what was edited, and a comparison cannot be judged from a picture that shows one side of it. Leave it out when the request is not relative to other blocks.',
			},
			reverseMap: {
				type: 'object',
				description: 'Optional reverse mapping for client IDs',
			},
			customCSS: {
				type: 'string',
				description: 'Full custom CSS value to replace the site global styles CSS',
			},
		},
	},
	output_schema: {
		type: 'object',
		properties: {
			result: {
				type: 'object',
				properties: {
					success: {
						type: 'boolean',
						description: 'Whether the block edits were applied successfully.',
					},
					message: {
						type: 'string',
						description: 'Human-readable success or error message.',
					},
					captureNotes: {
						type: 'array',
						items: { type: 'string' },
						description:
							'Sentences about what the attached screenshots do and do not show, kept apart from the message.',
					},
					contrastFailures: {
						type: 'number',
						description:
							'How many text blocks the edit affects measured below WCAG AA contrast against what renders behind them.',
					},
					contrastBackdrops: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								clientId: { type: 'string' },
								name: { type: 'string' },
								ownBackground: { type: 'boolean' },
								textClientIds: { type: 'array', items: { type: 'string' } },
								readableText: {
									type: 'string',
									description:
										'A text colour measured readable on this backdrop, as #RRGGBB; absent when none is.',
								},
							},
						},
						description:
							'The blocks painting backgrounds that edited text fails contrast against, with the text over each, for a correction to target.',
					},
					outcome: {
						type: 'string',
						enum: [ 'updated', 'no-changes' ],
						description: 'Whether a successful call changed editor content.',
					},
					changeType: {
						type: 'string',
						enum: [ 'text-content', 'other' ],
						description:
							'Whether the edit only updated block text content or included another change type.',
					},
					error: {
						type: 'string',
						description: 'Error details when success is false.',
					},
					details: {
						type: 'object',
						description:
							'Optional details about the applied changes. `attributeResults` lists every updated attribute that failed. `moreAppliedAttributes` counts, for each block, the attributes that applied or were already set but are not listed there.',
					},
				},
				required: [ 'success', 'message' ],
			},
			returnToAgent: {
				type: 'boolean',
			},
			agentMessage: {
				type: 'string',
			},
			__file_parts: {
				type: 'array',
				description:
					'Files (typically a canvas screenshot) sent alongside the result rather than inside it. Omitted when the tool produced none.',
			},
		},
		required: [ 'result', 'returnToAgent' ],
	},
	callback: applyBlockEditsCallback,
	meta: {
		webmcp: { public: true },
	},
};
