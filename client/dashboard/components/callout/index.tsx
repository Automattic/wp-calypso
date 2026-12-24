import { Icon } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { Stack } from '@wordpress/ui';
import { forwardRef } from 'react';
import { Card } from '../card';
import { Text } from '../text';
import type { CalloutProps } from './types';
import './styles.scss';

function UnforwardedCallout(
	{
		title,
		titleAs: TitleComponent = Text,
		icon,
		image,
		imageAlt,
		imageVariant = 'default',
		description,
		actions,
		variant = 'default',
	}: CalloutProps,
	ref: React.ForwardedRef< HTMLElement >
) {
	const isMobileViewport = useViewportMatch( 'mobile', '<' );
	return (
		<Card
			ref={ ref }
			role="article"
			className={ `dashboard-callout is-${ variant } is-image-${ imageVariant }` }
		>
			<Stack gap="xl" align="stretch" justify="stretch" className="dashboard-callout__h-container">
				<Stack
					direction="column"
					gap="lg"
					align="flex-start"
					justify="flex-start"
					className="dashboard-callout__content"
				>
					{ icon && <Icon icon={ icon } /> }
					<TitleComponent className="dashboard-callout__title">{ title }</TitleComponent>
					{ description }
					{ actions }
				</Stack>
				{ image && ! isMobileViewport && (
					<Stack
						direction="column"
						gap="sm"
						align="stretch"
						justify="stretch"
						className="dashboard-callout__image"
					>
						{ typeof image === 'string' ? <img src={ image } alt={ imageAlt } /> : image }
					</Stack>
				) }
			</Stack>
		</Card>
	);
}

/**
 * The Callout component is a visually prominent layout element used to
 * highlight a key feature, message, or promotional content. It typically
 * includes a title, supporting description, image and/or icon, and a
 * single call-to-action (CTA) button or link.
 */
export const Callout = forwardRef( UnforwardedCallout );
