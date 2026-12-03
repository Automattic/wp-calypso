import { createLink } from '@tanstack/react-router';
import {
	__experimentalHeading as Heading,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Icon,
} from '@wordpress/components';
import { isRTL } from '@wordpress/i18n';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { TextBlur } from '../../../components/text-blur';

/**
 * The shell both Home money cards share: title and period, a big total with one line under it,
 * the breakdown, and a footnote pinned to the bottom so the pair lines up side by side.
 */
export function MoneyCard( {
	title,
	period,
	total,
	totalSuffix,
	subtitle,
	isLoading,
	visual,
	footnote,
	notice,
	chart,
	children,
}: {
	/** Something to fix before money can arrive, in the footnote's place. */
	notice?: ReactNode;
	/** A full-width chart between the total and the rows. */
	chart?: ReactNode;
	title: string;
	period?: string;
	total?: string;
	/** Smaller words after the total, like "to go". */
	totalSuffix?: string;
	subtitle?: ReactNode;
	isLoading?: boolean;
	visual?: ReactNode;
	footnote?: ReactNode;
	children: ReactNode;
} ) {
	return (
		<Card className="a4a-home-money">
			<div className="a4a-home-money__body">
				<HStack
					alignment="top"
					justify="space-between"
					spacing={ 4 }
					className="a4a-home-money__top"
				>
					<VStack spacing={ 2 } className="a4a-home-money__head">
						{ total && (
							<span className="a4a-home-money__total">
								<TextBlur isBlurred={ !! isLoading } length={ 4 }>
									{ total }
								</TextBlur>
								{ totalSuffix && (
									<span className="a4a-home-money__total-suffix">{ totalSuffix }</span>
								) }
							</span>
						) }
						<VStack spacing={ 0 }>
							<HStack justify="space-between" alignment="baseline">
								<Heading level={ 2 } size={ 15 } weight={ 500 } lineHeight="20px">
									{ title }
								</Heading>
							</HStack>
							{ subtitle && (
								<Text size={ 13 } lineHeight="20px" variant="muted">
									{ subtitle }
								</Text>
							) }
						</VStack>
					</VStack>
					{ ( visual || period ) && (
						<VStack spacing={ 2 } alignment="topRight" className="a4a-home-money__visual">
							{ period && (
								<Text size={ 13 } lineHeight="20px" variant="muted">
									{ period }
								</Text>
							) }
							{ visual }
						</VStack>
					) }
				</HStack>
				{ chart }
				<ul className="a4a-home-money__rows">{ children }</ul>
				{ notice && <div className="a4a-home-money__notice">{ notice }</div> }
				{ footnote && ! notice && (
					<Text size={ 12 } lineHeight="16px" variant="muted" className="a4a-home-money__footnote">
						{ footnote }
					</Text>
				) }
			</div>
		</Card>
	);
}

const RowAnchor = forwardRef< HTMLAnchorElement, ComponentPropsWithoutRef< 'a' > >(
	( props, ref ) => <a ref={ ref } { ...props } />
);
RowAnchor.displayName = 'RowAnchor';
const RouterRowAnchor = createLink( RowAnchor );

/**
 * One line of a breakdown: an optional colour key, a label with a detail under it, the amount.
 * With `to`, the whole line opens that page.
 */
export function MoneyRow( {
	lead,
	label,
	detail,
	amount,
	color,
	to,
	href,
	isLoading,
	onClick,
}: {
	/** A big figure before the label, such as a commission rate. */
	lead?: string;
	label: string;
	detail?: ReactNode;
	amount?: string;
	color?: string;
	to?: string;
	/** An outside page, opened in a new tab. */
	href?: string;
	isLoading?: boolean;
	onClick?: () => void;
} ) {
	const content = (
		<>
			{ color && (
				<span
					className="a4a-home-money__swatch"
					style={ { background: color } }
					aria-hidden="true"
				/>
			) }
			{ lead && <span className="a4a-home-money__lead">{ lead }</span> }
			<span className="a4a-home-money__label">
				<Text size={ 13 } lineHeight="20px">
					{ label }
				</Text>
				{ detail && (
					<Text size={ 12 } lineHeight="16px" variant="muted">
						{ detail }
					</Text>
				) }
			</span>
			{ amount && (
				<Text size={ 13 } weight={ 500 } lineHeight="20px">
					<TextBlur isBlurred={ !! isLoading } length={ 3 }>
						{ amount }
					</TextBlur>
				</Text>
			) }
			{ ( to || href ) && (
				<Icon
					className="a4a-home-money__chevron"
					icon={ isRTL() ? chevronLeft : chevronRight }
					size={ 20 }
				/>
			) }
		</>
	);
	return (
		<li className="a4a-home-money__row">
			{ href && (
				<a
					href={ href }
					target="_blank"
					rel="noreferrer"
					className="a4a-home-money__row-inner"
					onClick={ onClick }
				>
					{ content }
				</a>
			) }
			{ ! href && to && (
				<RouterRowAnchor to={ to } className="a4a-home-money__row-inner" onClick={ onClick }>
					{ content }
				</RouterRowAnchor>
			) }
			{ ! href && ! to && <div className="a4a-home-money__row-inner">{ content }</div> }
		</li>
	);
}
