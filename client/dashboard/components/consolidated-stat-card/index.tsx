import {
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
	__experimentalHeading as Heading,
	Button,
	Dropdown,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { info } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useRef, useState } from 'react';
import { Card, CardBody } from '../card';
import { Text } from '../text';
import { TextBlur } from '../text-blur';
import type { ReactNode } from 'react';

import './style.scss';

interface ConsolidatedStatCardProps {
	value: string | number;
	footerText: string;
	footerAction?: ReactNode;
	popoverTitle?: string;
	popoverContent?: ReactNode;
	isLoading?: boolean;
}

export default function ConsolidatedStatCard( {
	value,
	footerText,
	footerAction,
	popoverTitle,
	popoverContent,
	isLoading = false,
}: ConsolidatedStatCardProps ) {
	const [ isPopoverOpen, setIsPopoverOpen ] = useState( false );
	const dropdownRef = useRef< HTMLDivElement >( null );

	return (
		<Card className="consolidated-stat-card">
			<CardBody>
				<Stack direction="column" gap="sm">
					<Heading level={ 2 } size={ 20 } weight={ 500 }>
						<TextBlur isBlurred={ isLoading } length={ 8 }>
							{ value }
						</TextBlur>
					</Heading>
					<Stack gap="xs" align="center" justify="flex-start">
						<Text tone="muted">{ footerText }</Text>
						{ popoverContent && (
							<Dropdown
								ref={ dropdownRef }
								open={ isPopoverOpen }
								onToggle={ setIsPopoverOpen }
								focusOnMount
								popoverProps={ {
									placement: 'bottom',
									offset: 12,
									shift: true,
									resize: false,
									onFocusOutside: () => {
										// Dropdown stays open when focus moves to a dialog, such as the Help Center.
										if ( ! dropdownRef.current?.contains( document.activeElement ) ) {
											setIsPopoverOpen( false );
										}
									},
								} }
								renderToggle={ ( { isOpen, onToggle } ) => (
									<Button
										size="small"
										icon={ info }
										iconSize={ 18 }
										title={ __( 'Click to learn more' ) }
										aria-label={
											popoverTitle
												? sprintf(
														/* translators: %s is the name of the stat, e.g. "Total payouts" */
														__( 'Learn more about %s' ),
														popoverTitle
													)
												: __( 'Learn more' )
										}
										aria-expanded={ isOpen }
										onClick={ onToggle }
									/>
								) }
								renderContent={ () => (
									<DropdownContentWrapper paddingSize="none">
										<div className="consolidated-stat-card__popover-content">
											{ popoverContent }
										</div>
									</DropdownContentWrapper>
								) }
							/>
						) }
					</Stack>
					{ footerAction && (
						// VStack stretches its children, which would centre the button's label.
						<Stack gap="sm" align="center" justify="flex-start">
							{ footerAction }
						</Stack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
