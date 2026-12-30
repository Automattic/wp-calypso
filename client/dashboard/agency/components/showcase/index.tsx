import { Icon } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { Card } from '../../../components/card';
import { SectionHeader } from '../../../components/section-header';
import { Text } from '../../../components/text';
import { RowArrows, useRowScroll } from './row-arrows';
import type { RowArrowLabels } from './row-arrows';
import type { ReactNode } from 'react';

import './accents.scss';
import './style.scss';

export interface ShowcaseItem {
	id: string;
	/** The maker's accent key: woo, jetpack or neutral (see accents.scss). */
	accent: string;
	eyebrow: string;
	glyph: JSX.Element;
	title: string;
	/** The product's logo, which then leads over the title. Logos fill their box differently, so each sets its height. */
	lockup?: { src: string; alt: string; height: number };
	/** Wider than its place in the row gives it, so its description shows. */
	isWide?: boolean;
	/** A sentence on what it does; shown only where the words have a column of their own. */
	description?: string;
	meta?: ReactNode;
	art: ReactNode;
	action?: ReactNode;
	secondaryAction?: ReactNode;
}

export default function Showcase( {
	title,
	arrowLabels,
	items,
}: {
	title: string;
	arrowLabels: RowArrowLabels;
	items: ShowcaseItem[];
} ) {
	const { rowRef, canScroll, isInset, page } = useRowScroll< HTMLUListElement >();

	return (
		<Stack direction="column" gap="lg">
			<SectionHeader
				level={ 2 }
				title={ title }
				actions={ <RowArrows canScroll={ canScroll } page={ page } labels={ arrowLabels } /> }
			/>
			<ul
				ref={ rowRef }
				className={ clsx( 'dashboard-showcase', {
					'can-back': isInset && canScroll.back,
					'can-forward': isInset && canScroll.forward,
				} ) }
			>
				{ items.map( ( item, index ) => (
					<li
						key={ item.id }
						className={ clsx( 'dashboard-showcase__item', { 'is-wide': item.isWide } ) }
					>
						<Card
							isBorderless
							className={ clsx( 'dashboard-showcase__tile', {
								'is-lead': index === 0,
								'is-wide': item.isWide && index > 0,
							} ) }
							data-accent={ item.accent }
						>
							<div className="dashboard-showcase__body">
								<Stack
									direction="column"
									gap="sm"
									align="flex-start"
									justify="flex-start"
									className="dashboard-showcase__text"
								>
									<Stack
										gap="sm"
										align="center"
										justify="flex-start"
										className="dashboard-showcase__eyebrow"
									>
										<Icon className="dashboard-showcase__glyph" icon={ item.glyph } size={ 16 } />
										<Text variant="heading-sm" className="dashboard-showcase__eyebrow-label">
											{ item.eyebrow }
										</Text>
									</Stack>
									{ item.lockup && (
										<img
											className="dashboard-showcase__lockup"
											src={ item.lockup.src }
											alt={ item.lockup.alt }
											style={ { blockSize: item.lockup.height } }
										/>
									) }
									<Text
										variant={ item.lockup ? 'heading-lg' : 'heading-xl' }
										className="dashboard-showcase__title"
									>
										{ item.title }
									</Text>
									{ item.description && (
										<Text variant="body-lg" className="dashboard-showcase__description">
											{ item.description }
										</Text>
									) }
									{ item.meta && <Text className="dashboard-showcase__meta">{ item.meta }</Text> }
								</Stack>
								<div className="dashboard-showcase__art" aria-hidden="true">
									<div className="dashboard-showcase__object">{ item.art }</div>
								</div>
								{ item.action && (
									<Stack
										gap="lg"
										align="center"
										justify="flex-start"
										wrap="wrap"
										className="dashboard-showcase__action"
									>
										{ item.action }
										{ item.secondaryAction }
									</Stack>
								) }
							</div>
						</Card>
					</li>
				) ) }
			</ul>
		</Stack>
	);
}
