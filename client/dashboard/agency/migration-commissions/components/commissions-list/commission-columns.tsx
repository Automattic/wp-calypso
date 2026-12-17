import { Button, Popover } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { info } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { useState, ComponentProps } from 'react';
import { Text } from '../../../../components/text';
import { formatDate } from '../../../../utils/datetime';
import { urlToSlug } from '../../../../utils/url';

import './commission-columns.scss';

export const SiteColumn = ( { site }: { site: string } ) => {
	return urlToSlug( site );
};

export const MigratedOnColumn = ( {
	migratedOn,
	locale,
}: {
	migratedOn: number;
	locale: string;
} ) => {
	const date = new Date( migratedOn * 1000 );
	return <>{ formatDate( date, locale ) }</>;
};

export const ReviewStatusColumn = ( {
	reviewStatus,
	rejectionReason,
}: {
	reviewStatus: string;
	rejectionReason?: string;
} ) => {
	const [ isPopoverVisible, setIsPopoverVisible ] = useState( false );
	const [ infoButtonAnchor, setInfoButtonAnchor ] = useState< HTMLButtonElement | null >( null );

	// Don't show a badge if status is empty
	if ( ! reviewStatus ) {
		return null;
	}

	const getStatusProps = (): {
		statusText: string;
		intent: NonNullable< ComponentProps< typeof Badge >[ 'intent' ] >;
	} | null => {
		switch ( reviewStatus ) {
			case 'paid':
				return { statusText: __( 'Paid' ), intent: 'stable' };
			case 'verified':
				return { statusText: __( 'Confirmed' ), intent: 'stable' };
			case 'rejected':
				return { statusText: __( 'Ineligible' ), intent: 'informational' };
			case 'ineligible':
				return { statusText: __( 'Ineligible' ), intent: 'informational' };
			case 'reverification':
				return { statusText: __( 'Pending re-verification' ), intent: 'informational' };
			case 'pending':
				return { statusText: __( 'Pending' ), intent: 'medium' };
			default:
				// Unknown status - don't show a badge
				return null;
		}
	};

	const statusProps = getStatusProps();

	if ( ! statusProps ) {
		return null;
	}

	const badge = <Badge intent={ statusProps.intent }>{ statusProps.statusText }</Badge>;

	if ( ( reviewStatus === 'rejected' || reviewStatus === 'ineligible' ) && rejectionReason ) {
		return (
			<Stack gap="xs" align="center" justify="flex-start">
				{ badge }
				<Button
					ref={ setInfoButtonAnchor }
					size="small"
					icon={ info }
					iconSize={ 18 }
					label={ __( 'View ineligibility reason' ) }
					onClick={ () => setIsPopoverVisible( ( visible ) => ! visible ) }
				/>
				{ isPopoverVisible && (
					<Popover
						anchor={ infoButtonAnchor }
						offset={ 12 }
						placement="bottom"
						focusOnMount
						onClose={ () => setIsPopoverVisible( false ) }
					>
						<Stack direction="column" gap="xs" className="migrations-commission-status-popover">
							<Text variant="heading-md">{ __( 'Ineligibility reason' ) }</Text>
							<Text>{ rejectionReason }</Text>
						</Stack>
					</Popover>
				) }
			</Stack>
		);
	}

	return badge;
};
