import React from 'react';
import type { Stack } from '@wordpress/ui';

/**
 * Layout configuration for action/suffix positioning
 */
export type ItemLayout = 'inline' | 'stacked';

export interface IconListItemProps {
	/**
	 * The main label that identifies the item.
	 */
	title: React.ReactNode;
	/**
	 * Optional supporting text that provides additional context or
	 * detail about the item.
	 */
	description?: React.ReactNode;
	/**
	 * An optional visual element such as an icon or small illustration
	 * to enhance recognition or provide visual interest.
	 */
	decoration?: React.ReactNode;
	/**
	 * Optional content to display at the end of the item (e.g., actions, badges).
	 */
	suffix?: React.ReactNode;
	/**
	 * Optional CSS class name(s) to apply to the item.
	 */
	className?: string;
	/**
	 * Controls the overall visual density of the item, including spacing
	 * between the decoration/icon and the content, as well as the spacing
	 * between the title and description text. When set to `'low'`, it also
	 * adjusts the title typography (e.g., a smaller title font size) to
	 * match the denser layout.
	 * @default 'medium'
	 */
	density?: 'low' | 'medium' | 'high';

	/**
	 * Controls the layout of the suffix relative to content.
	 * - 'inline': Suffix appears horizontally next to content (default)
	 * - 'stacked': Suffix appears below content in a vertical stack
	 * @default 'inline'
	 */
	layout?: ItemLayout;

	/**
	 * Vertical alignment of an inline suffix relative to the content.
	 * @default 'center'
	 */
	suffixAlignment?: 'center' | 'top';

	/**
	 * Overrides the density-based gap between the content and the suffix.
	 */
	suffixSpacing?: React.ComponentProps< typeof Stack >[ 'gap' ];
}

export interface IconListProps {
	/**
	 * The main label that identifies the list.
	 */
	title?: string;
	/**
	 * Optional supporting text that provides additional context or
	 * detail about the list.
	 */
	description?: string;
	/**
	 * The elements, which should include one instance of the `IconList.Item`
	 * component.
	 */
	children: React.ReactNode;
}
