import { Card as CoreCard, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { forwardRef } from 'react';

import './style.scss';

type CardSize = 'xSmall' | 'small' | 'medium' | 'large';

type SectionPadding = CardSize | 'none';

type SectionSize =
	| SectionPadding
	| {
			blockStart?: SectionPadding;
			blockEnd?: SectionPadding;
			inlineStart?: SectionPadding;
			inlineEnd?: SectionPadding;
	  };

const PADDING_SLUGS: Record< SectionPadding, string > = {
	none: 'none',
	xSmall: 'x-small',
	small: 'small',
	medium: 'medium',
	large: 'large',
};

function getSectionSizeClasses( size?: SectionSize ) {
	if ( ! size ) {
		return undefined;
	}

	if ( typeof size === 'string' ) {
		return `dashboard-card__section--${ PADDING_SLUGS[ size ] }`;
	}

	return [
		`dashboard-card__section--block-start-${ PADDING_SLUGS[ size.blockStart ?? 'medium' ] }`,
		`dashboard-card__section--block-end-${ PADDING_SLUGS[ size.blockEnd ?? 'medium' ] }`,
		`dashboard-card__section--inline-start-${ PADDING_SLUGS[ size.inlineStart ?? 'medium' ] }`,
		`dashboard-card__section--inline-end-${ PADDING_SLUGS[ size.inlineEnd ?? 'medium' ] }`,
	];
}

type CardProps = React.ComponentPropsWithoutRef< typeof CoreCard.Root > & {
	size?: CardSize;
	isBorderless?: boolean;
};

export const Card = forwardRef< HTMLDivElement, CardProps >(
	( { size = 'medium', isBorderless, className, ...props }, ref ) => (
		<CoreCard.Root
			ref={ ref }
			{ ...props }
			className={ clsx(
				'dashboard-card',
				size !== 'medium' && `dashboard-card--${ PADDING_SLUGS[ size ] }`,
				isBorderless && 'dashboard-card--borderless',
				className
			) }
		/>
	)
);

Card.displayName = 'DashboardCard';

type CardBodyProps = React.ComponentPropsWithoutRef< typeof CoreCard.Content > & {
	size?: SectionSize;
};

export const CardBody = forwardRef< HTMLDivElement, CardBodyProps >(
	( { size, className, ...props }, ref ) => (
		<CoreCard.Content
			ref={ ref }
			{ ...props }
			className={ clsx( 'dashboard-card__body', getSectionSizeClasses( size ), className ) }
		/>
	)
);

CardBody.displayName = 'DashboardCardBody';

type CardHeaderProps = React.ComponentPropsWithoutRef< typeof CoreCard.Header > & {
	size?: SectionSize;
};

export const CardHeader = forwardRef< HTMLDivElement, CardHeaderProps >(
	( { size, className, ...props }, ref ) => (
		<CoreCard.Header
			ref={ ref }
			{ ...props }
			className={ clsx( 'dashboard-card__header', getSectionSizeClasses( size ), className ) }
		/>
	)
);

CardHeader.displayName = 'DashboardCardHeader';

type CardFooterProps = React.ComponentPropsWithoutRef< typeof Stack > & {
	size?: SectionSize;
	isBorderless?: boolean;
};

export const CardFooter = forwardRef< HTMLDivElement, CardFooterProps >(
	( { size, isBorderless, className, ...props }, ref ) => (
		<Stack
			ref={ ref }
			align="center"
			justify="space-between"
			gap="sm"
			{ ...props }
			className={ clsx(
				'dashboard-card__footer',
				isBorderless && 'dashboard-card__footer--borderless',
				getSectionSizeClasses( size ),
				className
			) }
		/>
	)
);

CardFooter.displayName = 'DashboardCardFooter';

export function CardDivider( { className, ...props }: React.ComponentPropsWithoutRef< 'hr' > ) {
	return <hr { ...props } className={ clsx( 'dashboard-card__divider', className ) } />;
}

export function CardMedia( { className, ...props }: React.ComponentPropsWithoutRef< 'div' > ) {
	return <div { ...props } className={ clsx( 'dashboard-card__media', className ) } />;
}
