import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import devSiteBanner from 'calypso/assets/images/a8c-for-agencies/dev-site-banner.svg';
import { Card, CardBody } from '../../../../components/card';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';
import { ApprovalGate, useIsApprovalGated } from '../../../approval/components/approval-gate';

interface DevSiteCardProps {
	/** Undefined until the license query settles, and if it failed. */
	availableDevSites: number | undefined;
	/** Undefined under the same conditions as `availableDevSites`. */
	devSiteLimit: number | undefined;
	isAgencyApproved: boolean;
	onClick: () => void;
}

export default function DevSiteCard( {
	availableDevSites,
	devSiteLimit,
	isAgencyApproved,
	onClick,
}: DevSiteCardProps ) {
	const isCountKnown = availableDevSites !== undefined && devSiteLimit !== undefined;
	const isGated = useIsApprovalGated();
	const [ isGateOpen, setIsGateOpen ] = useState( false );

	return (
		<Card isBorderless variant="secondary">
			{ isGateOpen && <ApprovalGate kind="dev-site" onClose={ () => setIsGateOpen( false ) } /> }
			<CardBody>
				<Stack direction="column" gap="lg">
					<img src={ devSiteBanner } alt="" />
					<Stack direction="column" gap="xs">
						<Text variant="body-xl">{ __( 'Start building for free' ) }</Text>
						<Text tone="muted" render={ <p /> }>
							{ __(
								'Develop WordPress.com sites for as long as you need, with free development sites. Only pay when you launch!'
							) }
						</Text>
					</Stack>
					<Stack direction="column" gap="xs" align="flex-start" justify="center">
						<Text tone="muted">
							<TextBlur isBlurred={ ! isCountKnown } length={ 20 }>
								{ sprintf(
									/* translators: %1$d is the number of free licenses left, %2$d the total allowance. */
									__( '%1$d of %2$d free licenses available' ),
									availableDevSites ?? 0,
									devSiteLimit ?? 0
								) }
							</TextBlur>
						</Text>
						<Button
							variant="link"
							size="compact"
							disabled={ ! isGated && ( ! availableDevSites || ! isAgencyApproved ) }
							accessibleWhenDisabled
							onClick={ isGated ? () => setIsGateOpen( true ) : onClick }
							__next40pxDefaultSize
						>
							{ __( 'Create a site now' ) }
						</Button>
					</Stack>
				</Stack>
			</CardBody>
		</Card>
	);
}
