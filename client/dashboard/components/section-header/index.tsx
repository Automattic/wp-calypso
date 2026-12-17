import { __experimentalText as Text } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { ButtonStack } from '../button-stack';
import type { SectionHeaderProps } from './types';
import type { JSX } from 'react';
import './style.scss';

/**
 * The SectionHeader component provides a consistently structured introduction
 * to a section of content, combining a title, optional description/decoration,
 * and contextual actions. It is used to add hierarchy and clarity within page
 * content or nested in composite components such as SummaryButtonList, or DataFormFields.
 */
export const SectionHeader = ( {
	title,
	description,
	actions,
	decoration,
	headingId,
	prefix,
	className,
	level = 2,
}: SectionHeaderProps ) => {
	const HeadingTag = `h${ level }` as keyof JSX.IntrinsicElements;
	return (
		<Stack
			direction="column"
			gap="sm"
			className={ clsx( 'dashboard-section-header', `is-level-${ level }`, className ) }
		>
			{ prefix && <div className="dashboard-section-header__prefix">{ prefix }</div> }
			<Stack
				gap="sm"
				align="center"
				justify="flex-start"
				className="dashboard-section-header__heading-row"
			>
				{ decoration && (
					<span className="dashboard-section-header__decoration">{ decoration }</span>
				) }
				<Stack
					gap="xl"
					align="center"
					justify="space-between"
					wrap="wrap"
					style={ { flex: 1, minWidth: 0 } }
				>
					<Stack direction="column" gap="sm" style={ { flex: '1000 1 auto' } }>
						<HeadingTag className="dashboard-section-header__heading" id={ headingId }>
							{ title }
						</HeadingTag>
						{ description && (
							<Text variant="muted" className="dashboard-section-header__description">
								{ description }
							</Text>
						) }
					</Stack>

					{ !! actions && (
						<ButtonStack
							wrap
							justify="flex-start"
							expanded={ false }
							alignment="flex-start"
							className="dashboard-section-header__actions"
							style={ { flex: '1 1 auto' } }
						>
							{ actions }
						</ButtonStack>
					) }
				</Stack>
			</Stack>
		</Stack>
	);
};
