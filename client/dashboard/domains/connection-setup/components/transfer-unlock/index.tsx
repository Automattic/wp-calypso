import { fetchDomainInboundTransferStatus } from '@automattic/api-core';
import { Button, Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { lock } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import Notice from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { TransferStepComponentProps } from '../../types';

export function TransferUnlock( {
	onNextStep,
	domainName,
	inboundTransferStatusInfo,
}: TransferStepComponentProps ) {
	const [ isChecking, setIsChecking ] = useState( false );
	const [ error, setError ] = useState< string | null >( null );
	const [ allowSkip, setAllowSkip ] = useState( false );

	const isInitiallyUnlocked = inboundTransferStatusInfo?.unlocked === true;
	const isInitiallyUnknown = inboundTransferStatusInfo?.unlocked === null;

	const handleCheckUnlock = async () => {
		setIsChecking( true );
		setError( null );

		try {
			const result = await fetchDomainInboundTransferStatus( domainName );

			if ( result.unlocked === true || allowSkip || isInitiallyUnknown ) {
				onNextStep();
			} else if ( result.unlocked === null ) {
				setError( __( "Can't get the domain's lock status" ) );
				setAllowSkip( true );
				setIsChecking( false );
			} else {
				setError( __( 'Your domain is still locked' ) );
				setIsChecking( false );
			}
		} catch {
			setError( __( "Can't get the domain's lock status" ) );
			setAllowSkip( true );
			setIsChecking( false );
		}
	};

	const getErrorMessage = () => {
		if ( allowSkip ) {
			return __(
				'Can’t get the domain’s lock status. If you’ve already unlocked it, wait a few minutes and try again.'
			);
		}
		return __(
			'Your domain is still locked. If you’ve already unlocked it, wait a few minutes and try again.'
		);
	};

	const getHeadingText = () => {
		if ( isInitiallyUnknown || allowSkip ) {
			return __( "Can't get the domain's lock status" );
		}
		return __( 'Your domain is locked' );
	};

	const getButtonText = () => {
		if ( isInitiallyUnknown || allowSkip ) {
			return __( 'Skip domain lock verification' );
		}
		return __( 'I’ve unlocked my domain' );
	};

	return (
		<Stack direction="column" gap="xl">
			{ error && ! isChecking && <Notice variant="error">{ getErrorMessage() }</Notice> }
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						{ ! isInitiallyUnlocked && (
							<Stack gap="sm" align="center" justify="flex-start">
								<Icon icon={ lock } />
								<Heading level={ 3 } variant="heading-xl">
									{ getHeadingText() }
								</Heading>
							</Stack>
						) }
						<Text render={ <p /> }>
							{ ( isInitiallyUnknown || allowSkip ) && (
								<>{ __( 'Please check that your domain is unlocked.' ) } </>
							) }
							{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
							<span>
								{ __(
									'Domain providers lock domains to prevent unauthorized transfers. You’ll need to unlock it on your domain provider’s settings page. Some domain providers require you to contact them via their customer support to unlock it.'
								) }
							</span>
						</Text>
						<Text render={ <p /> }>
							{ __( 'It might take a few minutes for any changes to take effect.' ) }
							<br />
							{ __( 'Once you have unlocked your domain click on the button below to proceed.' ) }
						</Text>

						<Stack gap="sm" align="center" justify="flex-start">
							<Button
								variant="primary"
								onClick={ handleCheckUnlock }
								isBusy={ isChecking }
								disabled={ isChecking }
							>
								{ getButtonText() }
							</Button>
						</Stack>
					</Stack>
				</CardBody>
			</Card>
		</Stack>
	);
}
