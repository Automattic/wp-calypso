import { Card, Gridicon } from '@automattic/components';
import { useMobileBreakpoint } from '@automattic/viewport-react';
import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useState, useRef } from 'react';
import InfoModal from 'calypso/a8c-for-agencies/components/a4a-info-modal';
import A4APopover from 'calypso/a8c-for-agencies/components/a4a-popover';
import A4APopoverTrigger from 'calypso/a8c-for-agencies/components/a4a-popover/trigger';
import TextPlaceholder from 'calypso/a8c-for-agencies/components/text-placeholder';

import './style.scss';

interface CardInfoProps {
	title?: string;
	children?: React.ReactNode;
	wrapperRef: React.RefObject< HTMLElement | null >;
	footerText: string;
	footerAction?: React.ReactNode;
}

const CardInfo = ( { children, wrapperRef, footerText, title, footerAction }: CardInfoProps ) => {
	const [ showPopover, setShowPopover ] = useState( false );
	const triggerRef = useRef< HTMLSpanElement >( null );
	const translate = useTranslate();
	const isMobile = useMobileBreakpoint();

	return (
		<>
			<div
				className={ clsx( 'consolidated-stats-card__label-wrapper', {
					mobile: isMobile,
				} ) }
			>
				<div className="consolidated-stats-card__label">
					{ footerText }
					{ ! isMobile && (
						<A4APopoverTrigger
							ref={ triggerRef }
							className="consolidated-stats-card__info-icon"
							title={ translate( 'Click to learn more' ) }
							aria-label={
								title
									? ( translate( 'Learn more about %(statName)s', {
											args: { statName: title },
										} ) as string )
									: translate( 'Learn more' )
							}
							onActivate={ () => setShowPopover( ( visible ) => ! visible ) }
						>
							<Gridicon icon="info-outline" size={ 16 } />
						</A4APopoverTrigger>
					) }
				</div>
				{ isMobile && (
					<Button
						className="consolidated-stats-card__info-mobile"
						onClick={ () => setShowPopover( true ) }
					>
						<Gridicon icon="info-outline" size={ 12 } />
						<span>{ translate( 'More info' ) }</span>
					</Button>
				) }
			</div>
			{ footerAction && (
				<div className="consolidated-stats-card__footer-action">{ footerAction }</div>
			) }
			{ showPopover &&
				( isMobile ? (
					<InfoModal title={ title ?? '' } onClose={ () => setShowPopover( false ) }>
						{ children }
					</InfoModal>
				) : (
					<A4APopover
						title=""
						offset={ 12 }
						wrapperRef={ wrapperRef }
						focusOnMount
						onFocusOutside={ () => {
							// The trigger closes the popover itself.
							if ( ! triggerRef.current?.contains( document.activeElement ) ) {
								setShowPopover( false );
							}
						} }
					>
						{ children }
					</A4APopover>
				) ) }
		</>
	);
};

interface ConsolidatedStatsCardProps {
	value: string | number;
	footerText: string;
	footerAction?: React.ReactNode;
	popoverTitle?: string;
	popoverContent: React.ReactNode;
	isLoading?: boolean;
}

export function ConsolidatedStatsCard( {
	value,
	footerText,
	footerAction,
	popoverTitle,
	popoverContent,
	isLoading = false,
}: ConsolidatedStatsCardProps ) {
	const cardRef = useRef< HTMLDivElement | null >( null );

	return (
		<Card compact ref={ cardRef } className="consolidated-stats-card">
			<div className="consolidated-stats-card__value">
				{ isLoading ? <TextPlaceholder /> : value }
			</div>
			<CardInfo
				title={ popoverTitle }
				wrapperRef={ cardRef }
				footerText={ footerText }
				footerAction={ footerAction }
			>
				<div className="consolidated-stats-card__popover-content">{ popoverContent }</div>
			</CardInfo>
		</Card>
	);
}

interface ConsolidatedStatsGroupProps {
	className?: string;
	children: React.ReactNode;
}

export function ConsolidatedStatsGroup( { className, children }: ConsolidatedStatsGroupProps ) {
	return <div className={ clsx( 'consolidated-stats-group', className ) }>{ children }</div>;
}
