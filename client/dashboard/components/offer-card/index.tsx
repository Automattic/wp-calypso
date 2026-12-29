import { formatNumber } from '@automattic/number-formatters';
import { Button } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { wpcomLink } from '../../utils/link';
import { Card, CardBody } from '../card';
import { Text } from '../text';
import abstractDotsSvg from './abstract-dots.svg';
import devSiteBanner from './dev-site-banner.svg';
import type { ReactNode } from 'react';
import './style.scss';

interface OfferCardProps {
	onClick?: () => void;
	layout?: 'inline' | 'stacked';
	className?: string;
	title?: ReactNode;
	description?: string;
	ctaLabel?: string;
	href?: string;
	image?: ReactNode;
}

export default function OfferCard( {
	onClick,
	layout = 'inline',
	className,
	title,
	description: descriptionOverride,
	ctaLabel,
	href: hrefOverride,
	image: imageOverride,
}: OfferCardProps ) {
	const isSmallViewport = useViewportMatch( 'small', '<' );
	const isStacked = layout === 'stacked';
	const isInlineCollapsed = ! isStacked && isSmallViewport;

	const offerDiscountPercentage = formatNumber( 0.55, {
		numberFormatOptions: { style: 'percent' },
	} );

	const offer = sprintf(
		// translators: %s is a percentage like 55% off
		__( 'Get a free domain and up to %s off' ),
		offerDiscountPercentage
	);

	const description = sprintf(
		// translators: %s is a percentage like 55% off
		__(
			'Save up to %s on annual plans and get a free custom domain for a year. Your next site is just a step away.'
		),
		offerDiscountPercentage
	);

	const image = isStacked ? devSiteBanner : abstractDotsSvg;
	const href = hrefOverride ?? wpcomLink( '/setup/onboarding' );

	const getStackProps = () => {
		if ( isStacked ) {
			return { direction: 'column', gap: 'sm' } as const;
		}
		if ( isInlineCollapsed ) {
			return { direction: 'column', gap: 'sm', align: 'flex-start' } as const;
		}
		return {
			gap: 'xl',
			align: 'center',
			justify: 'center',
			className: 'offer-card__content--inline',
		} as const;
	};

	const content = (
		<Stack { ...getStackProps() }>
			{ imageOverride }
			{ ! imageOverride && ( isStacked || ! isSmallViewport ) && (
				<img
					style={ isStacked ? undefined : { width: '64px', flexShrink: 0 } }
					src={ image }
					alt=""
					aria-hidden="true"
				/>
			) }
			<Stack direction="column" gap="xs">
				{ typeof title === 'string' || ! title ? (
					<Text variant={ isStacked ? 'body-xl' : 'heading-md' }>{ title ?? offer }</Text>
				) : (
					title
				) }
				<Text tone="muted" render={ <p /> }>
					{ descriptionOverride ?? description }
				</Text>
			</Stack>
			<div style={ { flexShrink: 0 } }>
				<Button
					variant="link"
					href={ href }
					onClick={ onClick }
					size="compact"
					__next40pxDefaultSize
				>
					{ ctaLabel ?? __( 'Unlock offer' ) }
				</Button>
			</div>
		</Stack>
	);

	return (
		<Card
			isBorderless
			variant="secondary"
			className={ clsx( 'offer-card', className, { 'offer-card--stacked': isStacked } ) }
		>
			<CardBody>{ content }</CardBody>
		</Card>
	);
}
